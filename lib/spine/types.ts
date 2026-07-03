/**
 * Data-spine domain types (T2-A). The spine sits BETWEEN the period files and the
 * UI: it loads period folders, resolves the correct targets, applies the
 * adjustments ledger + agent lifecycle, and exposes a period-scoped scoring API.
 * The pure engine (lib/engine) is unchanged; the spine only feeds and shapes it.
 */

import type { MonthPillars } from "@/lib/engine/types";

export type PeriodStatus = "preliminary" | "final";

/** period.yml, plus derived flags (revised = a v2 corrected file exists). */
export interface PeriodMeta {
  period: string; // YYYY-MM
  status: PeriodStatus;
  upload_ref: string | null;
  uploaded: string | null;
  notes: string | null;
  revised: boolean;
  schema_version: number;
}

/** annotations.yml entry — attached to a period, rendered wherever it appears. */
export interface Annotation {
  period: string;
  kind: string; // systemic_event | correction | ...
  label: string;
  note: string;
}

/** agents.yml entry — lifecycle (ARCHITECTURE v1.2 §B). */
export interface AgentLifecycle {
  alias: string;
  status: "active" | "departed";
  start_period: string;
  end_period: string | null;
  note: string | null;
}

export type ReasonCode = "chargeback" | "reversal" | "correction" | "other";

/** adjustments/YYYY-MM.csv row (ARCHITECTURE v1.2 §A). */
export interface Adjustment {
  manager_alias: string;
  amount_usd: number; // signed
  origin_period: string;
  reason_code: ReasonCode;
  note: string;
  ledger_period: string; // the file's YYYY-MM (the period it lands in)
}

/** getAvailablePeriods() element. */
export interface Period {
  period: string;
  status: PeriodStatus;
  files: string[];
  hasRetention: boolean;
  validation: "pass" | "error" | "unknown";
  revised: boolean;
  annotation: Annotation | null;
  meta: PeriodMeta;
}

/** Provenance stamp carried on every score (ARCHITECTURE v1.1 §D). */
export interface CalculationSnapshot {
  engine_version: string; // package.json version
  input_file: string; // repo-relative path
  input_version: string; // "v1" | "v2" (correction lineage)
  targets_file: string; // e.g. "2026-H2"
  upload_ref: string | null;
}

/** An adjustment actually applied to an open period's capital input. */
export interface AppliedAdjustment {
  amount_usd: number;
  origin_period: string;
  reason_code: ReasonCode;
  note: string;
}

export type ScoreTone = "good" | "watch" | "bad";

/** Display-only score status (never a score input). */
export interface StatusChip {
  score: number;
  band: ScoreTone;
  label: string; // "On target" | "Watch" | "Action needed"
  period_status: PeriodStatus;
}

/** getAgentHistory()/getManagerView() element — one agent, one month. */
export interface AgentMonth {
  alias: string;
  period: string;
  month: string;
  period_status: PeriodStatus;
  lifecycle_status: "active" | "departed";
  pillars: MonthPillars;
  raw_score: number;
  final_score: number;
  redistributed: boolean;
  monthly_bonus: number; // under the period's targets + mode
  bonus_pct_salary: number;
  flags: string[]; // non-scoring review badges
  book_risk_flag: boolean;
  status_chip: StatusChip;
  capital_input_base: number; // retained_capital before adjustments
  capital_input_effective: number; // after open-period adjustments
  adjustments_applied: AppliedAdjustment[];
  snapshot: CalculationSnapshot;
  /** H1 only, when the period was revised: operational figure vs the payment record. */
  differs_from_payment_record?: boolean;
}

/** getDeskHistory() element — desk aggregate = MEDIAN with n (ARCHITECTURE v1.1 §C). */
export interface DeskMonth {
  period: string;
  month: string;
  period_status: PeriodStatus;
  n: number; // agents in the aggregate (departed excluded)
  median_score: number | null;
  median_capital: number | null;
  median_retention: number | null;
  median_engagement: number | null;
  systemic_event: boolean;
  annotation: Annotation | null;
}
