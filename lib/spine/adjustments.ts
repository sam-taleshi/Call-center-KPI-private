/**
 * Adjustments ledger (ARCHITECTURE v1.2 §A). Forex deposits reverse and trades get
 * disputed weeks after a period closes; frozen period folders can't absorb that,
 * the ledger does.
 *
 * Application rule (the whole point):
 *   - Rows in data/adjustments/YYYY-MM.csv book into period YYYY-MM.
 *   - They modify that period's Retained Capital input ONLY WHILE the period is
 *     OPEN (preliminary). A FINAL period is NEVER recomputed — /overview never
 *     moves. Attempting to apply a ledger row to a final period is a hard error
 *     (closed-period immunity), which the demo exercises.
 *
 * Validation of the ledger rows themselves (origin_period exists + is final,
 * reason non-empty, PII) lives in validateData.ts.
 */

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { AgentMonthInput } from "@/lib/engine/types";
import { readKeyedCsv } from "@/lib/spine/csv";
import { DATA_DIR } from "@/lib/spine/config";
import type { Adjustment, AppliedAdjustment, PeriodMeta, ReasonCode } from "@/lib/spine/types";

const REASONS: readonly ReasonCode[] = ["chargeback", "reversal", "correction", "other"];

export function adjustmentsPath(period: string): string {
  return path.join(DATA_DIR, "adjustments", `${period}.csv`);
}

/** Parse a ledger CSV. Unknown reason_code is coerced to "other" here; the
 *  validator is what flags empty/invalid reasons as errors. */
export function parseLedger(period: string, text: string): Adjustment[] {
  const { rows } = readKeyedCsv(text);
  const out: Adjustment[] = [];
  for (const { rec } of rows) {
    const alias = rec.manager_alias ?? "";
    if (alias === "") continue;
    const amount = Number(rec.amount_usd ?? "");
    const reasonRaw = (rec.reason_code ?? "") as ReasonCode;
    out.push({
      manager_alias: alias,
      amount_usd: Number.isFinite(amount) ? amount : 0,
      origin_period: rec.origin_period ?? "",
      reason_code: REASONS.includes(reasonRaw) ? reasonRaw : "other",
      note: rec.note ?? "",
      ledger_period: period,
    });
  }
  return out;
}

/** Load the ledger that books into `period` (empty if no file). */
export function loadLedger(period: string): Adjustment[] {
  const p = adjustmentsPath(period);
  if (!existsSync(p)) return [];
  return parseLedger(period, readFileSync(p, "utf8"));
}

export interface AppliedResult {
  inputs: AgentMonthInput[]; // capital adjusted per alias (open period only)
  appliedByAlias: Map<string, AppliedAdjustment[]>;
}

/**
 * Apply a ledger to a period's engine inputs.
 *   - FINAL period + any rows  -> throws (closed-period immunity).
 *   - PRELIMINARY period       -> adds each alias's signed amounts to its
 *                                 retained_capital and records what was applied.
 *   - No rows                  -> inputs returned unchanged.
 */
export function applyLedgerToPeriod(
  meta: PeriodMeta,
  inputs: AgentMonthInput[],
  ledger: Adjustment[],
): AppliedResult {
  if (ledger.length > 0 && meta.status === "final") {
    throw new Error(
      `Closed-period immunity: period ${meta.period} is FINAL and must never be recomputed, but ${ledger.length} adjustment row(s) target it. Book the adjustment into the current OPEN period instead (ARCHITECTURE v1.2 §A).`,
    );
  }

  const byAlias = new Map<string, AppliedAdjustment[]>();
  for (const a of ledger) {
    const list = byAlias.get(a.manager_alias) ?? [];
    list.push({
      amount_usd: a.amount_usd,
      origin_period: a.origin_period,
      reason_code: a.reason_code,
      note: a.note,
    });
    byAlias.set(a.manager_alias, list);
  }

  const adjusted = inputs.map((m) => {
    const applied = byAlias.get(m.key);
    if (!applied || applied.length === 0) return m;
    const delta = applied.reduce((s, x) => s + x.amount_usd, 0);
    return { ...m, retained_capital: m.retained_capital + delta };
  });

  return { inputs: adjusted, appliedByAlias: byAlias };
}
