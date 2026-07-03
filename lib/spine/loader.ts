/**
 * Period loader: reads a period folder's CSVs and builds the engine's
 * AgentMonthInput rows. This is the generalized replacement for lib/ingest/h1.ts
 * (which stays, unchanged, powering the frozen golden). Feeding computeBackPay the
 * rows this loader produces for 2026-02..06 reproduces the H1 golden numbers
 * bit-for-bit (proved in lib/spine/bit_identity.test.ts).
 *
 * Rules preserved from the H1 loader:
 *  - Join on ALIAS, never real names.
 *  - Trio-only scoring falls out naturally: only Lida/Radin/Lara have retention
 *    rows, so the financials⋈retention join yields exactly the trio.
 *  - No usable call feed -> activity_composite = null (redistributed, SOT §9).
 *  - Conduct = 1.0 (misconduct-only gate; trio clean, SOT §10).
 */

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { AgentMonthInput } from "@/lib/engine/types";
import { H1_MONTHLY_SALARY } from "@/lib/config/defaults";
import { readKeyedCsv } from "@/lib/spine/csv";
import {
  PERIODS_DIR,
  loadAgents,
  loadPeriodMeta,
  listPeriodDirs,
  periodHasV2,
  annotationForPeriod,
} from "@/lib/spine/config";
import type { AgentLifecycle } from "@/lib/spine/types";

function reportPath(period: string, version: "v1" | "v2"): string {
  const name = version === "v2" ? "manager_report.v2.csv" : "manager_report.csv";
  return path.join(PERIODS_DIR, period, name);
}
function retentionPath(period: string): string {
  return path.join(PERIODS_DIR, period, "manager_retention.csv");
}

interface Financial {
  month: string;
  net_deposit: number;
}
interface Retention {
  month: string;
  start: number;
  end: number;
  reactivated: number;
  redeposit: number;
}

/** Parse a period's financials -> alias -> {month, net_deposit}. */
export function parsePeriodFinancials(text: string): Map<string, Financial> {
  const { rows } = readKeyedCsv(text);
  const map = new Map<string, Financial>();
  for (const { rec } of rows) {
    const alias = rec.manager ?? "";
    const month = rec.month ?? "";
    if (alias === "" || month === "") continue;
    const net = Number(rec.net_deposit_usd ?? "");
    if (!Number.isFinite(net)) continue;
    map.set(alias, { month, net_deposit: net });
  }
  return map;
}

/** Parse a period's retention -> alias -> row. */
export function parsePeriodRetention(text: string): Map<string, Retention> {
  const { rows } = readKeyedCsv(text);
  const map = new Map<string, Retention>();
  for (const { rec } of rows) {
    const alias = rec.manager ?? "";
    const month = rec.month ?? "";
    if (alias === "" || month === "") continue;
    const start = Number(rec.active_clients_start_of_month ?? "");
    const end = Number(rec.active_clients_end_of_month ?? "");
    const reactivated = Number(rec.reactivated_clients ?? "");
    const redeposit = Number(rec.redeposit_clients ?? "");
    if (![start, end, reactivated, redeposit].every(Number.isFinite)) continue;
    map.set(alias, { month, start, end, reactivated, redeposit });
  }
  return map;
}

/** True when the agent is active for the given period per agents.yml lifecycle. */
export function isActiveForPeriod(agent: AgentLifecycle, period: string): boolean {
  if (agent.start_period > period) return false;
  if (agent.end_period && period > agent.end_period) return false;
  return true;
}

export interface PeriodInputs {
  period: string;
  /** Which report file version was used ("v2" when a correction exists). */
  input_version: "v1" | "v2";
  input_file: string; // repo-relative
  inputs: AgentMonthInput[]; // scored agents for the month (empty if no retention)
}

/**
 * Build engine inputs for one period. Uses the v2 corrected report when present
 * (operational outputs use the latest version — ARCHITECTURE v1.1 §E). A revised
 * period MUST carry a `correction` annotation, else this throws loudly.
 */
export function loadPeriodInputs(
  period: string,
  agents: AgentLifecycle[] = loadAgents(),
  forceVersion?: "v1" | "v2",
): PeriodInputs {
  const revised = periodHasV2(period);
  if (revised) {
    const ann = annotationForPeriod(period);
    if (!ann || ann.kind !== "correction") {
      throw new Error(
        `Period ${period} has a v2 correction file but no matching \`kind: correction\` annotation in annotations.yml — refusing to load. Add the annotation (ARCHITECTURE v1.1 §E).`,
      );
    }
  }

  // Operational outputs use the latest version (v2 when present); callers can pin
  // v1 to compute differs_from_payment_record (ARCHITECTURE v1.1 §E).
  const version: "v1" | "v2" = forceVersion ?? (revised ? "v2" : "v1");
  const rPath = reportPath(period, version);
  const financials = parsePeriodFinancials(readFileSync(rPath, "utf8"));

  const inputs: AgentMonthInput[] = [];
  const retPath = retentionPath(period);
  if (existsSync(retPath)) {
    const retention = parsePeriodRetention(readFileSync(retPath, "utf8"));
    const activeAliases = new Set(
      agents.filter((a) => isActiveForPeriod(a, period)).map((a) => a.alias),
    );
    for (const [alias, ret] of retention) {
      const fin = financials.get(alias);
      if (!fin) continue; // retention without financials — skip (validator flags)
      if (!activeAliases.has(alias)) continue; // lifecycle exclusion
      inputs.push({
        key: alias,
        name: alias,
        month: ret.month,
        monthly_salary: H1_MONTHLY_SALARY,
        retained_capital: fin.net_deposit,
        clients_start: ret.start,
        active_clients_end: ret.end,
        reactivated: ret.reactivated,
        redeposit_clients: ret.redeposit,
        activity_composite: null, // no usable call feed (SOT §9)
        conduct_multiplier: 1.0, // misconduct-only gate; trio clean (SOT §10)
      });
    }
  }

  return {
    period,
    input_version: version,
    input_file: path.relative(process.cwd(), rPath),
    inputs,
  };
}

/**
 * All scored H1 back-pay inputs (2026-02..06 trio), gathered from the period
 * structure. Feeding these to computeBackPay reproduces the golden numbers.
 */
export function loadScoredH1Inputs(): AgentMonthInput[] {
  const agents = loadAgents();
  const rows: AgentMonthInput[] = [];
  for (const period of listPeriodDirs()) {
    // H1 scored window only — periods that actually carry retention.
    const pi = loadPeriodInputs(period, agents);
    if (pi.inputs.length > 0) rows.push(...pi.inputs);
  }
  return rows;
}

/** Meta convenience re-export for callers that only need the loader surface. */
export { loadPeriodMeta };
