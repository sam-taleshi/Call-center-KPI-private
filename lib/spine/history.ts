/**
 * Period-scoped scoring API — what the UI consumes (ARCHITECTURE §3, v1.1 §C/§D,
 * v1.2 §A/§B). Everything routes through the pure engine; the spine only feeds it
 * period-correct inputs, targets, adjustments, and lifecycle.
 *
 * Auth seam (deliberate, SOT anti-gaming): getAgentHistory(alias) returns ONLY
 * that alias's rows — never peers' absolute numbers. getManagerView() is the
 * explicit peer-absolute surface, used by the manager-facing views until the auth
 * release ships per-agent self-view.
 */

import { computeScope } from "@/lib/engine/score";
import type { EngineSettings } from "@/lib/engine/types";
import {
  engineVersion,
  listPeriodDirs,
  loadAgents,
  loadAnnotations,
  loadPeriodMeta,
  settingsForPeriod,
  targetsIdForPeriod,
  annotationForPeriod,
} from "@/lib/spine/config";
import { loadPeriodInputs } from "@/lib/spine/loader";
import { applyLedgerToPeriod, loadLedger } from "@/lib/spine/adjustments";
import type {
  AgentLifecycle,
  AgentMonth,
  Annotation,
  DeskMonth,
  PeriodMeta,
  ScoreTone,
  StatusChip,
} from "@/lib/spine/types";

export interface PeriodRange {
  from?: string; // inclusive YYYY-MM
  to?: string; // inclusive YYYY-MM
}

/** Display-only score bands (NEVER a score input). §2.1/§A traffic-light semantics. */
const BAND_GOOD = 90;
const BAND_WATCH = 70;
function scoreBand(score: number): { band: ScoreTone; label: string } {
  if (score >= BAND_GOOD) return { band: "good", label: "On target" };
  if (score >= BAND_WATCH) return { band: "watch", label: "Watch" };
  return { band: "bad", label: "Action needed" };
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  if (s.length % 2 === 1) return s[mid] ?? null;
  return ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

function inRange(period: string, range?: PeriodRange): boolean {
  if (!range) return true;
  if (range.from && period < range.from) return false;
  if (range.to && period > range.to) return false;
  return true;
}

interface ScoredPeriod {
  period: string;
  month: string;
  meta: PeriodMeta;
  agents: AgentMonth[]; // all scored agents this period (manager-view granularity)
}

/** Score every active agent for one period, with adjustments + snapshot + lifecycle. */
function scorePeriod(period: string, agents: AgentLifecycle[]): ScoredPeriod {
  const meta = loadPeriodMeta(period);
  const settings: EngineSettings = settingsForPeriod(period);
  const targetsId = targetsIdForPeriod(period);
  const version = engineVersion();

  const loaded = loadPeriodInputs(period, agents);
  const baseInputs = loaded.inputs;
  const baseCapByAlias = new Map(baseInputs.map((m) => [m.key, m.retained_capital]));

  // Adjustments apply only while the period is OPEN (closed-period immunity).
  const ledger = meta.status === "preliminary" ? loadLedger(period) : [];
  const { inputs: adjInputs, appliedByAlias } = applyLedgerToPeriod(meta, baseInputs, ledger);

  // differs_from_payment_record: H1 revised periods only.
  const isH1 = targetsId.endsWith("H1");
  let v1FinalByAlias: Map<string, number> | null = null;
  if (meta.revised && isH1) {
    const v1 = loadPeriodInputs(period, agents, "v1");
    const v1Scope = computeScope(v1.inputs, settings);
    v1FinalByAlias = new Map(v1Scope.agents.map((r) => [r.key, r.final_score]));
  }

  const scope = computeScope(adjInputs, settings);
  const activeStatus = new Map(agents.map((a) => [a.alias, a.status]));

  const scored: AgentMonth[] = scope.agents.map((r) => {
    const band = scoreBand(r.final_score);
    const chip: StatusChip = {
      score: r.final_score,
      band: band.band,
      label: band.label,
      period_status: meta.status,
    };
    const base = baseCapByAlias.get(r.key) ?? r.pillars.capital;
    const effective = adjInputs.find((m) => m.key === r.key)?.retained_capital ?? base;
    const applied = appliedByAlias.get(r.key) ?? [];

    const month: AgentMonth = {
      alias: r.key,
      period,
      month: r.month,
      period_status: meta.status,
      lifecycle_status: activeStatus.get(r.key) ?? "active",
      pillars: r.pillars,
      raw_score: r.raw_score,
      final_score: r.final_score,
      redistributed: r.redistributed,
      monthly_bonus: r.monthly_bonus,
      bonus_pct_salary: r.bonus_pct_salary,
      flags: r.review_badges ?? [],
      book_risk_flag: r.book_risk_flag ?? false,
      status_chip: chip,
      capital_input_base: base,
      capital_input_effective: effective,
      adjustments_applied: applied,
      snapshot: {
        engine_version: version,
        input_file: loaded.input_file,
        input_version: loaded.input_version,
        targets_file: targetsId,
        upload_ref: meta.upload_ref,
      },
    };
    if (v1FinalByAlias) {
      const v1 = v1FinalByAlias.get(r.key);
      month.differs_from_payment_record = v1 !== undefined && Math.abs(v1 - r.final_score) > 1e-9;
    }
    return month;
  });

  return { period, month: scored[0]?.month ?? period, meta, agents: scored };
}

/** Periods that actually carry scored agents (have retention), within range. */
function scoredPeriods(range?: PeriodRange): ScoredPeriod[] {
  const agents = loadAgents();
  const out: ScoredPeriod[] = [];
  for (const period of listPeriodDirs()) {
    if (!inRange(period, range)) continue;
    const sp = scorePeriod(period, agents);
    if (sp.agents.length > 0) out.push(sp);
  }
  return out;
}

/**
 * Desk history — per-month aggregate. Desk aggregate = MEDIAN with n
 * (ARCHITECTURE v1.1 §C). Departed agents are already excluded by the loader.
 */
export function getDeskHistory(range?: PeriodRange): DeskMonth[] {
  const annotations = loadAnnotations();
  return scoredPeriods(range).map((sp) => {
    const finals = sp.agents.map((a) => a.final_score);
    const caps = sp.agents.map((a) => a.pillars.capital);
    const rets = sp.agents.map((a) => a.pillars.retention);
    const engs = sp.agents.map((a) => a.pillars.engagement);
    const annotation = annotationForPeriod(sp.period, annotations);
    return {
      period: sp.period,
      month: sp.month,
      period_status: sp.meta.status,
      n: sp.agents.length,
      median_score: median(finals),
      median_capital: median(caps),
      median_retention: median(rets),
      median_engagement: median(engs),
      systemic_event: annotation?.kind === "systemic_event",
      annotation,
    };
  });
}

/**
 * Agent history — AUTH SEAM. Returns ONLY the named alias's monthly rows. No peer
 * absolutes ever cross this boundary.
 */
export function getAgentHistory(alias: string, range?: PeriodRange): AgentMonth[] {
  const out: AgentMonth[] = [];
  for (const sp of scoredPeriods(range)) {
    const mine = sp.agents.find((a) => a.alias === alias);
    if (mine) out.push(mine);
  }
  return out;
}

/**
 * Manager view — the EXPLICIT peer-absolute surface. Returns every agent's rows,
 * grouped by period. Used by manager-facing screens until per-agent self-view
 * ships with auth (ARCHITECTURE v1.1 §G).
 */
export function getManagerView(range?: PeriodRange): { period: string; month: string; agents: AgentMonth[] }[] {
  return scoredPeriods(range).map((sp) => ({ period: sp.period, month: sp.month, agents: sp.agents }));
}

export type { Annotation };
