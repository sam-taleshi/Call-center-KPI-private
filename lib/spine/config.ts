/**
 * Config + metadata loaders for the data spine. Every dial the engine consumes is
 * configuration read from data/ (CLAUDE.md: money/scoring values are config, never
 * hardcoded). Targets YAML maps to the engine's EngineSettings; a test asserts the
 * two committed targets files map bit-identically to the config defaults, so the
 * period path reproduces the H1 golden numbers.
 */

import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import type { EngineSettings, BonusMode, SettingsStatus } from "@/lib/engine/types";
import { parseYamlMap, type YamlValue } from "@/lib/spine/yaml";
import type { AgentLifecycle, Annotation, PeriodMeta, PeriodStatus } from "@/lib/spine/types";

export const DATA_DIR = path.join(process.cwd(), "data");
export const PERIODS_DIR = path.join(DATA_DIR, "periods");

/** Engine version for the calculation snapshot — the package.json version. */
export function engineVersion(): string {
  const pkg = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8")) as {
    version?: string;
  };
  return pkg.version ?? "0.0.0";
}

// ── scalar getters (loud on the wrong type) ───────────────────────────────────
function num(doc: Record<string, YamlValue>, key: string): number {
  const v = doc[key];
  if (typeof v !== "number") throw new Error(`config: "${key}" must be a number`);
  return v;
}
function bool(doc: Record<string, YamlValue>, key: string): boolean {
  const v = doc[key];
  if (typeof v !== "boolean") throw new Error(`config: "${key}" must be a boolean`);
  return v;
}
function str(doc: Record<string, YamlValue>, key: string): string {
  const v = doc[key];
  if (typeof v !== "string") throw new Error(`config: "${key}" must be a string`);
  return v;
}

const MODES: readonly BonusMode[] = ["backpay_linear", "forward_progressive"];
const STATUSES: readonly SettingsStatus[] = ["UNAPPROVED", "APPROVED"];

/** Map a targets YAML document to a full EngineSettings object. */
export function settingsFromYaml(doc: Record<string, YamlValue>): EngineSettings {
  const weights = doc.weights;
  if (weights === null || typeof weights !== "object" || Array.isArray(weights)) {
    throw new Error('config: "weights" must be a map');
  }
  const w = weights as Record<string, YamlValue>;
  const mode = str(doc, "mode") as BonusMode;
  if (!MODES.includes(mode)) throw new Error(`config: bad mode "${mode}"`);
  const status = str(doc, "status") as SettingsStatus;
  if (!STATUSES.includes(status)) throw new Error(`config: bad status "${status}"`);

  return {
    TARGET_CAPITAL: num(doc, "target_capital"),
    TARGET_ENGAGE: num(doc, "target_engage"),
    TARGET_ACTIVITY: num(doc, "target_activity"),
    TARGET_ACTIVITY_PENDING_LIVE_FEED: bool(doc, "target_activity_pending_live_feed"),
    CEILING_PCT: num(doc, "ceiling_pct"),
    CAP_PCT: num(doc, "cap_pct"),
    FLOOR: num(doc, "floor"),
    CURVE_P: num(doc, "curve_p"),
    WEIGHTS: {
      capital: num(w, "capital"),
      retention: num(w, "retention"),
      engagement: num(w, "engagement"),
      activity: num(w, "activity"),
    },
    mode,
    redistribute_service_activity: bool(doc, "redistribute_service_activity"),
    status,
    payout_authorized: bool(doc, "payout_authorized"),
    concentration_cap_enabled: bool(doc, "concentration_cap_enabled"),
    CONC_CAP_PCT: num(doc, "conc_cap_pct"),
    RISK_FLAG_THRESHOLD: num(doc, "risk_flag_threshold"),
    conduct_pipeline_enabled: bool(doc, "conduct_pipeline_enabled"),
  };
}

/** Which half-year targets file a period uses (2026-01..06 -> 2026-H1, etc.). */
export function targetsIdForPeriod(period: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  if (!m) throw new Error(`config: bad period "${period}"`);
  const year = m[1];
  const month = Number(m[2]);
  const half = month <= 6 ? "H1" : "H2";
  return `${year}-${half}`;
}

/** Load + map a targets file (by id, e.g. "2026-H1") to EngineSettings. */
export function loadTargets(id: string): EngineSettings {
  const file = path.join(DATA_DIR, "targets", `${id}.yml`);
  return settingsFromYaml(parseYamlMap(readFileSync(file, "utf8")));
}

/** Resolve the EngineSettings for a given period. */
export function settingsForPeriod(period: string): EngineSettings {
  return loadTargets(targetsIdForPeriod(period));
}

// ── agents.yml ────────────────────────────────────────────────────────────────
export function parseAgents(text: string): AgentLifecycle[] {
  const doc = parseYamlMap(text);
  const list = doc.agents;
  if (!Array.isArray(list)) throw new Error("agents.yml: expected an agents sequence");
  return list.map((raw) => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("agents.yml: each agent must be a map");
    }
    const a = raw as Record<string, YamlValue>;
    const status = str(a, "status");
    if (status !== "active" && status !== "departed") {
      throw new Error(`agents.yml: bad status "${status}"`);
    }
    return {
      alias: str(a, "alias"),
      status,
      start_period: str(a, "start_period"),
      end_period: typeof a.end_period === "string" ? a.end_period : null,
      note: typeof a.note === "string" ? a.note : null,
    };
  });
}

export function loadAgents(): AgentLifecycle[] {
  return parseAgents(readFileSync(path.join(DATA_DIR, "agents.yml"), "utf8"));
}

// ── annotations.yml ─────────────────────────────────────────────────────────
export function parseAnnotations(text: string): Annotation[] {
  const doc = parseYamlMap(text);
  const list = doc.annotations;
  if (!Array.isArray(list)) throw new Error("annotations.yml: expected an annotations sequence");
  return list.map((raw) => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("annotations.yml: each annotation must be a map");
    }
    const a = raw as Record<string, YamlValue>;
    return {
      period: str(a, "period"),
      kind: str(a, "kind"),
      label: str(a, "label"),
      note: str(a, "note"),
    };
  });
}

export function loadAnnotations(): Annotation[] {
  return parseAnnotations(readFileSync(path.join(DATA_DIR, "annotations.yml"), "utf8"));
}

export function annotationForPeriod(period: string, all?: Annotation[]): Annotation | null {
  return (all ?? loadAnnotations()).find((a) => a.period === period) ?? null;
}

// ── column_labels.yml ─────────────────────────────────────────────────────────
export interface ColumnLabel {
  label: string;
  definition: string;
}
export function parseColumnLabels(text: string): Map<string, ColumnLabel> {
  const doc = parseYamlMap(text);
  const list = doc.labels;
  if (!Array.isArray(list)) throw new Error("column_labels.yml: expected a labels sequence");
  const map = new Map<string, ColumnLabel>();
  for (const raw of list) {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("column_labels.yml: each label must be a map");
    }
    const a = raw as Record<string, YamlValue>;
    map.set(str(a, "key"), { label: str(a, "label"), definition: str(a, "definition") });
  }
  return map;
}

export function loadColumnLabels(): Map<string, ColumnLabel> {
  return parseColumnLabels(readFileSync(path.join(DATA_DIR, "column_labels.yml"), "utf8"));
}

// ── period.yml + correction lineage ───────────────────────────────────────────
/** A period is "revised" when a *.v2.csv correction file exists in its folder. */
export function periodHasV2(period: string): boolean {
  const dir = path.join(PERIODS_DIR, period);
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((f) => f.endsWith(".v2.csv"));
}

export function parsePeriodMeta(period: string, text: string, revised: boolean): PeriodMeta {
  const doc = parseYamlMap(text);
  const status = str(doc, "status");
  if (status !== "preliminary" && status !== "final") {
    throw new Error(`period.yml (${period}): bad status "${status}"`);
  }
  return {
    period,
    status: status as PeriodStatus,
    upload_ref: typeof doc.upload_ref === "string" ? doc.upload_ref : null,
    uploaded: typeof doc.uploaded === "string" ? doc.uploaded : null,
    notes: typeof doc.notes === "string" ? doc.notes : null,
    revised,
    schema_version: typeof doc.schema_version === "number" ? doc.schema_version : 1,
  };
}

export function loadPeriodMeta(period: string): PeriodMeta {
  const text = readFileSync(path.join(PERIODS_DIR, period, "period.yml"), "utf8");
  return parsePeriodMeta(period, text, periodHasV2(period));
}

/** All period folders present on disk, sorted ascending. */
export function listPeriodDirs(): string[] {
  if (!existsSync(PERIODS_DIR)) return [];
  return readdirSync(PERIODS_DIR)
    .filter((name) => /^\d{4}-\d{2}$/.test(name) && existsSync(path.join(PERIODS_DIR, name, "period.yml")))
    .sort();
}
