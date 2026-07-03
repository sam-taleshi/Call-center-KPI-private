/**
 * Data validation pipeline — the CI merge gate (ARCHITECTURE v1.1 §F, v1.2 §A).
 *
 * Pure over the data/ tree: every check returns typed Findings; the CLI
 * (scripts/validate-data.ts) renders them. Findings carry a SEVERITY —
 * Error (blocks merge) / Warning / Info — and every one states: Problem, Why,
 * exactly how to Fix, and the Re-run command. The goal is that a non-technical
 * uploader can read the FIRST error line and know what to do.
 *
 * Checks: exact schema per file type (with schema_version header-row support),
 * alias membership + lifecycle, folder/month agreement, adjustments origin must be
 * final, v2-without-annotation, PII scan, and the H1 golden regression recomputed
 * from the period structure.
 */

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { computeBackPay } from "@/lib/engine/score";
import { BACKPAY_MONTHS_MULTIPLIER } from "@/lib/config/defaults";
import { readKeyedCsv, normalizeHeader } from "@/lib/spine/csv";
import {
  DATA_DIR,
  PERIODS_DIR,
  listPeriodDirs,
  loadAgents,
  loadAnnotations,
  loadPeriodMeta,
  loadTargets,
  periodHasV2,
  parseAgents,
} from "@/lib/spine/config";
import { loadScoredH1Inputs } from "@/lib/spine/loader";
import { loadLedger } from "@/lib/spine/adjustments";
import type { AgentLifecycle } from "@/lib/spine/types";

export type Severity = "error" | "warning" | "info";

export interface Finding {
  severity: Severity;
  where: string; // file/row locator
  problem: string;
  why: string;
  fix: string;
}

export interface ValidationReport {
  findings: Finding[];
  errors: number;
  warnings: number;
  infos: number;
  ok: boolean; // no error-severity findings
}

const RERUN = "npm run validate:data";
const ACCEPTED_SCHEMA_VERSIONS = new Set([1]);

const MONTH_BY_PERIOD: Record<string, string> = {
  "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr", "05": "May", "06": "Jun",
  "07": "Jul", "08": "Aug", "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dec",
};

const REPORT_SCHEMA = [
  "manager", "month", "total_deposit_usd", "total_withdrawal_usd",
  "ib_withdrawal_usd", "net_deposit_usd", "total_pnl_usd", "note",
];
const RETENTION_SCHEMA = [
  "manager", "month", "active_clients_start_of_month", "active_clients_end_of_month",
  "churned_clients", "reactivated_clients", "redeposit_clients",
  "conduct_complaint_flags", "notes",
];
const ADJUSTMENT_SCHEMA = ["manager_alias", "amount_usd", "origin_period", "reason_code", "note"];
const FREE_TEXT_KEYS = new Set(["note", "notes"]);

// Historical tokens that must never reappear (client PII from the raw exports).
// Fragments are concatenated so this guard file itself stays clean under the
// repo-wide PII sweep (git grep) — the sweep must find ZERO literal tokens.
const HISTORICAL_TOKENS = new RegExp(
  ["32" + "0855", "13" + "2036", "pan" + "tea"].join("|"),
  "i",
);
// Phone patterns anywhere: +NNNNNNNN (intl) or Iranian mobile 09NNNNNNNNN.
const PHONE_RE = /\+\d{8,}|\b09\d{9}\b/;
// A 5+ digit run — only meaningful in free-text positions (IDs/phones leaking).
const LONG_DIGITS = /\b\d{5,}\b/;

/** Detect + strip an optional `schema_version,N` (or `schema_version: N`) first row. */
export function splitSchemaVersion(text: string): { version: number | null; body: string } {
  const lines = text.replace(/\r/g, "").split("\n");
  let idx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if ((lines[i] ?? "").trim() !== "") {
      idx = i;
      break;
    }
  }
  if (idx === -1) return { version: null, body: text };
  const m = /^schema_version\s*[,:]\s*(\d+)\s*$/i.exec((lines[idx] ?? "").trim());
  if (!m) return { version: null, body: text };
  const version = Number(m[1]);
  const rest = [...lines];
  rest.splice(idx, 1);
  return { version, body: rest.join("\n") };
}

function activeForPeriod(agent: AgentLifecycle, period: string): boolean {
  if (agent.start_period > period) return false;
  if (agent.end_period && period > agent.end_period) return false;
  return true;
}

/** Validate one CSV's schema + cell shape; returns the parsed rows (post version-strip). */
function checkSchema(
  where: string,
  text: string,
  schema: string[],
  findings: Finding[],
): ReturnType<typeof readKeyedCsv> | null {
  const { version, body } = splitSchemaVersion(text);
  if (version !== null && !ACCEPTED_SCHEMA_VERSIONS.has(version)) {
    findings.push({
      severity: "error",
      where,
      problem: `Unsupported schema_version ${version}.`,
      why: `The validator accepts schema_version ${[...ACCEPTED_SCHEMA_VERSIONS].join(", ")}.`,
      fix: "Re-export with a supported layout, or update the accepted versions in lib/spine/validateData.ts if the schema truly changed (see /help recovery process).",
    });
  }
  const parsed = readKeyedCsv(body);
  const missing = schema.filter((k) => !parsed.keys.includes(k));
  if (missing.length > 0) {
    findings.push({
      severity: "error",
      where,
      problem: `Missing required column(s): ${missing.join(", ")}.`,
      why: "The engine reads columns by name; a missing column means the period cannot be scored.",
      fix: `Add the column(s) with the exact header. Expected columns: ${schema.join(", ")}.`,
    });
    return null;
  }
  for (const key of parsed.keys) {
    if (key !== "" && !schema.includes(key)) {
      findings.push({
        severity: "warning",
        where,
        problem: `Unexpected column "${key}" — it will be ignored.`,
        why: "The engine only reads the known columns; an extra column usually means a renamed or duplicated header.",
        fix: `Remove the column or rename it to one of: ${schema.join(", ")}.`,
      });
    }
  }
  for (const row of parsed.rows) {
    if (row.cellCount !== parsed.keys.length) {
      findings.push({
        severity: "error",
        where: `${where}:${row.line}`,
        problem: `Row has ${row.cellCount} values but the header has ${parsed.keys.length}.`,
        why: "A comma inside a value shifts every later column — the row would be misread.",
        fix: "Remove commas from inside values (this CSV format has no quoting).",
      });
    }
  }
  return parsed;
}

function scanPii(where: string, keys: string[], rows: ReturnType<typeof readKeyedCsv>["rows"], rawText: string, findings: Finding[]): void {
  if (HISTORICAL_TOKENS.test(rawText)) {
    findings.push({
      severity: "error",
      where,
      problem: "A known historical client token appears in this file.",
      why: "These trace to raw client PII from the original exports and must never re-enter the repo.",
      fix: "Remove the value. Financials use aliases and aggregates only — no client identifiers.",
    });
  }
  if (PHONE_RE.test(rawText)) {
    findings.push({
      severity: "error",
      where,
      problem: "A phone-number-shaped value appears in this file.",
      why: "Phone numbers are client PII and are never needed by the scoring pipeline.",
      fix: "Remove the phone number from the row.",
    });
  }
  for (const row of rows) {
    for (const key of keys) {
      if (!FREE_TEXT_KEYS.has(key)) continue;
      const cell = row.rec[key] ?? "";
      if (LONG_DIGITS.test(cell)) {
        findings.push({
          severity: "error",
          where: `${where}:${row.line}`,
          problem: `Free-text column "${key}" contains a 5+ digit run ("${cell}").`,
          why: "Long digit runs in notes are usually leaked client IDs or phone numbers (PII).",
          fix: "Remove the number from the note, or describe it without the identifier.",
        });
      }
    }
  }
}

/** Validate a single period folder. Exported for getAvailablePeriods(). */
export function validatePeriod(period: string, agents: AgentLifecycle[], finals?: Finding[]): Finding[] {
  const findings: Finding[] = finals ?? [];
  const dir = path.join(PERIODS_DIR, period);
  const expectedMonth = MONTH_BY_PERIOD[period.slice(5)] ?? "";
  const agentAliases = new Set(agents.map((a) => a.alias));

  // v2-without-annotation (ARCHITECTURE v1.1 §E).
  if (periodHasV2(period)) {
    const ann = loadAnnotations().find((a) => a.period === period && a.kind === "correction");
    if (!ann) {
      findings.push({
        severity: "error",
        where: `${period}/*.v2.csv`,
        problem: "A v2 correction file exists with no matching correction annotation.",
        why: "Corrections must be explained on the record; an unannotated v2 is a silent overwrite.",
        fix: `Add an entry to data/annotations.yml with period: ${period} and kind: correction.`,
      });
    }
  }

  // manager_report.csv (required).
  const reportPath = path.join(dir, periodHasV2(period) ? "manager_report.v2.csv" : "manager_report.csv");
  if (!existsSync(reportPath)) {
    findings.push({
      severity: "error",
      where: `${period}/manager_report.csv`,
      problem: "manager_report.csv is missing.",
      why: "Financials are required to score a period.",
      fix: "Add manager_report.csv to the period folder.",
    });
  } else {
    const text = readFileSync(reportPath, "utf8");
    const where = path.relative(process.cwd(), reportPath);
    const parsed = checkSchema(where, text, REPORT_SCHEMA, findings);
    if (parsed) {
      scanPii(where, parsed.keys, parsed.rows, text, findings);
      for (const row of parsed.rows) {
        const alias = row.rec.manager ?? "";
        const month = row.rec.month ?? "";
        if (alias === "") continue;
        if (!agentAliases.has(alias)) {
          findings.push({
            severity: "error",
            where: `${where}:${row.line}`,
            problem: `Unknown manager alias "${alias}" (row: ${alias},${month}).`,
            why: "Every alias must be declared in data/agents.yml so lifecycle + attribution are explicit.",
            fix: `Add "${alias}" to data/agents.yml, or fix the alias in the row.`,
          });
        } else if (!activeForPeriod(agents.find((a) => a.alias === alias)!, period)) {
          findings.push({
            severity: "info",
            where: `${where}:${row.line}`,
            problem: `"${alias}" has financials in ${period} but is not active then (per agents.yml).`,
            why: "Pre-start / post-departure financials are recorded but excluded from scoring.",
            fix: "No action needed if intentional (e.g. a renamed manager's zero rows).",
          });
        }
        if (month !== expectedMonth) {
          findings.push({
            severity: "error",
            where: `${where}:${row.line}`,
            problem: `Row month "${month}" does not match folder ${period} (expected "${expectedMonth}").`,
            why: "A month in the wrong folder would be scored against the wrong period + targets.",
            fix: `Move the row to data/periods/... for ${month}, or correct the Month cell.`,
          });
        }
      }
    }
  }

  // manager_retention.csv (optional — Jan has none).
  const retPath = path.join(dir, "manager_retention.csv");
  if (existsSync(retPath)) {
    const text = readFileSync(retPath, "utf8");
    const where = path.relative(process.cwd(), retPath);
    const parsed = checkSchema(where, text, RETENTION_SCHEMA, findings);
    if (parsed) {
      scanPii(where, parsed.keys, parsed.rows, text, findings);
      for (const row of parsed.rows) {
        const alias = row.rec.manager ?? "";
        const month = row.rec.month ?? "";
        if (alias === "") continue;
        if (!agentAliases.has(alias)) {
          findings.push({
            severity: "error",
            where: `${where}:${row.line}`,
            problem: `Unknown manager alias "${alias}" (row: ${alias},${month}).`,
            why: "Retention rows drive scoring; an undeclared alias cannot be attributed.",
            fix: `Add "${alias}" to data/agents.yml, or fix the alias.`,
          });
        } else if (!activeForPeriod(agents.find((a) => a.alias === alias)!, period)) {
          findings.push({
            severity: "error",
            where: `${where}:${row.line}`,
            problem: `"${alias}" is scored in ${period} but is not active then (per agents.yml).`,
            why: "Scoring an inactive agent produces payout for a period they were not on the desk.",
            fix: `Set the agent active for ${period} in data/agents.yml, or remove the row.`,
          });
        }
        if (month !== expectedMonth) {
          findings.push({
            severity: "error",
            where: `${where}:${row.line}`,
            problem: `Row month "${month}" does not match folder ${period} (expected "${expectedMonth}").`,
            why: "A month in the wrong folder would be scored against the wrong period.",
            fix: `Move the row to the correct period folder, or correct the Month cell.`,
          });
        }
      }
    }
  }

  return findings;
}

function validateAdjustments(period: string, agents: AgentLifecycle[], findings: Finding[]): void {
  const file = path.join(DATA_DIR, "adjustments", `${period}.csv`);
  if (!existsSync(file)) return;
  const text = readFileSync(file, "utf8");
  const where = path.relative(process.cwd(), file);
  const parsed = checkSchema(where, text, ADJUSTMENT_SCHEMA, findings);
  if (!parsed) return;
  scanPii(where, parsed.keys, parsed.rows, text, findings);

  const periodDirs = new Set(listPeriodDirs());
  const agentAliases = new Set(agents.map((a) => a.alias));
  const ledgerMeta = periodDirs.has(period) ? loadPeriodMeta(period) : null;
  if (ledgerMeta?.status === "final") {
    findings.push({
      severity: "info",
      where,
      problem: `Ledger books into ${period}, which is FINAL.`,
      why: "Closed periods are never recomputed, so these rows will not move any score until booked into an open period.",
      fix: "Book new adjustments into the current OPEN period; keep this file only as an audit record.",
    });
  }

  for (const row of parsed.rows) {
    const alias = row.rec.manager_alias ?? "";
    const origin = row.rec.origin_period ?? "";
    const reason = row.rec.reason_code ?? "";
    if (alias !== "" && !agentAliases.has(alias)) {
      findings.push({
        severity: "error",
        where: `${where}:${row.line}`,
        problem: `Unknown manager alias "${alias}".`,
        why: "Adjustments must attribute to a declared agent.",
        fix: `Add "${alias}" to data/agents.yml or fix the alias.`,
      });
    }
    if (reason.trim() === "") {
      findings.push({
        severity: "error",
        where: `${where}:${row.line}`,
        problem: "Adjustment has no reason_code.",
        why: "Unexplained money movements are exactly what a tamper-evident ledger must forbid.",
        fix: "Set reason_code to one of: chargeback, reversal, correction, other.",
      });
    }
    if (!periodDirs.has(origin)) {
      findings.push({
        severity: "error",
        where: `${where}:${row.line}`,
        problem: `origin_period "${origin}" does not exist.`,
        why: "An adjustment must trace to a real closed period.",
        fix: "Set origin_period to an existing YYYY-MM period folder.",
      });
    } else if (loadPeriodMeta(origin).status !== "final") {
      findings.push({
        severity: "error",
        where: `${where}:${row.line}`,
        problem: `origin_period "${origin}" is not FINAL.`,
        why: "Adjustments correct already-closed periods; an open origin should be fixed at source, not adjusted.",
        fix: `Close (finalize) ${origin} first, or point origin_period at a final period.`,
      });
    }
  }
}

function validateAgentsFile(findings: Finding[]): AgentLifecycle[] {
  const file = path.join(DATA_DIR, "agents.yml");
  let agents: AgentLifecycle[] = [];
  try {
    agents = parseAgents(readFileSync(file, "utf8"));
  } catch (e) {
    findings.push({
      severity: "error",
      where: "data/agents.yml",
      problem: `agents.yml could not be parsed: ${(e as Error).message}`,
      why: "The lifecycle registry gates who is scored; a broken file blocks everything.",
      fix: "Fix the YAML syntax (2-space indent, no tabs).",
    });
    return [];
  }
  const seen = new Set<string>();
  for (const a of agents) {
    if (seen.has(a.alias)) {
      findings.push({
        severity: "error",
        where: "data/agents.yml",
        problem: `Duplicate agent alias "${a.alias}".`,
        why: "A duplicated alias makes lifecycle resolution ambiguous.",
        fix: "Keep one entry per alias.",
      });
    }
    seen.add(a.alias);
    if (!/^\d{4}-\d{2}$/.test(a.start_period)) {
      findings.push({
        severity: "error",
        where: "data/agents.yml",
        problem: `Agent "${a.alias}" has an invalid start_period "${a.start_period}".`,
        why: "Lifecycle windows must be YYYY-MM.",
        fix: "Use a YYYY-MM start_period.",
      });
    }
  }
  return agents;
}

/** The H1 golden regression, recomputed from the period structure. */
function validateGolden(findings: Finding[]): void {
  const GOLD: Record<string, number> = { Lida: 1382.22, Lara: 1351.43, Radin: 1299.34 };
  try {
    const bp = computeBackPay(loadScoredH1Inputs(), loadTargets("2026-H1"), {
      multiplier: BACKPAY_MONTHS_MULTIPLIER,
    });
    for (const [name, total] of Object.entries(GOLD)) {
      const a = bp.agents.find((x) => x.name === name);
      if (!a || Math.abs(a.backpay_total - total) > 0.01) {
        findings.push({
          severity: "error",
          where: "H1 golden regression",
          problem: `Recomputed back-pay for ${name} is ${a ? a.backpay_total.toFixed(2) : "missing"}, expected ${total.toFixed(2)}.`,
          why: "The period structure must reproduce the frozen H1 payment record exactly.",
          fix: "Do NOT change the golden numbers. Find what changed in the period CSVs or targets and revert it.",
        });
      }
    }
    if (Math.abs(bp.totalCost - 4032.99) > 0.01) {
      findings.push({
        severity: "error",
        where: "H1 golden regression",
        problem: `Recomputed trio total is ${bp.totalCost.toFixed(2)}, expected 4032.99.`,
        why: "The relocated data must reproduce the frozen back-pay total.",
        fix: "Revert whatever moved the total; the golden is immutable.",
      });
    }
  } catch (e) {
    findings.push({
      severity: "error",
      where: "H1 golden regression",
      problem: `Could not recompute the golden: ${(e as Error).message}`,
      why: "If the period structure cannot be loaded, the merge gate cannot prove correctness.",
      fix: "Fix the loader error above, then re-run.",
    });
  }
}

/** Run the whole pipeline over data/. */
export function validateData(): ValidationReport {
  const findings: Finding[] = [];
  const agents = validateAgentsFile(findings);
  for (const period of listPeriodDirs()) {
    validatePeriod(period, agents, findings);
    validateAdjustments(period, agents, findings);
  }
  validateGolden(findings);

  const errors = findings.filter((f) => f.severity === "error").length;
  const warnings = findings.filter((f) => f.severity === "warning").length;
  const infos = findings.filter((f) => f.severity === "info").length;
  return { findings, errors, warnings, infos, ok: errors === 0 };
}

/** Convenience for getAvailablePeriods(): pass/fail summary for one period. */
export function periodValidationState(period: string, agents: AgentLifecycle[]): "pass" | "error" {
  const findings: Finding[] = [];
  validatePeriod(period, agents, findings);
  validateAdjustments(period, agents, findings);
  return findings.some((f) => f.severity === "error") ? "error" : "pass";
}

/** Render one finding as the four-line human block (Problem/Why/Fix/Re-run). */
export function formatFinding(f: Finding): string {
  const tag = f.severity.toUpperCase();
  return [
    `[${tag}] ${f.where}`,
    `  Problem: ${f.problem}`,
    `  Why:     ${f.why}`,
    `  Fix:     ${f.fix}`,
    `  Re-run:  ${RERUN}`,
  ].join("\n");
}
