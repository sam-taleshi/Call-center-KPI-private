/**
 * Validation pipeline (ARCHITECTURE v1.1 §F): the real data is clean, the severity
 * model works (Error blocks, Warning/Info don't), and the schema_version header row
 * is supported. Broken cases run against crafted fixtures in a throwaway period.
 */

import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  validateData,
  validatePeriod,
  splitSchemaVersion,
  type Finding,
} from "@/lib/spine/validateData";
import { PERIODS_DIR, loadAgents } from "@/lib/spine/config";

const REPORT_HEADER =
  "Manager,Month,Total Deposit (USD),Total Withdrawal (USD),IB Withdrawal (USD),Net Deposit (USD),Total PNL (USD),Note";

describe("validateData on the real tree", () => {
  const report = validateData();
  it("is clean — zero error-severity findings", () => {
    expect(report.errors).toBe(0);
    expect(report.ok).toBe(true);
  });
  it("recomputes the H1 golden with no regression finding", () => {
    expect(report.findings.filter((f) => f.where.includes("golden"))).toHaveLength(0);
  });
});

describe("schema_version header-row support", () => {
  it("strips an accepted schema_version row", () => {
    const { version, body } = splitSchemaVersion(`schema_version,1\n${REPORT_HEADER}\n`);
    expect(version).toBe(1);
    expect(body.trim().startsWith("Manager,")).toBe(true);
  });
  it("returns null version when absent (default accepted)", () => {
    expect(splitSchemaVersion(REPORT_HEADER).version).toBeNull();
  });
});

describe("severity model against broken fixtures", () => {
  // 2025-02 is a throwaway id (no period.yml -> ignored by listPeriodDirs) chosen
  // so the seed's Mahya (start 2026-05) is NOT active for it -> the INFO case fires.
  const TMP = path.join(PERIODS_DIR, "2025-02");
  afterAll(() => rmSync(TMP, { recursive: true, force: true }));

  function findingsFor(reportCsv: string): Finding[] {
    mkdirSync(TMP, { recursive: true });
    writeFileSync(path.join(TMP, "manager_report.csv"), reportCsv);
    return validatePeriod("2025-02", loadAgents());
  }

  it("ERROR: unknown alias + wrong month for the folder", () => {
    const f = findingsFor(`${REPORT_HEADER}\nSophia,Jan,1,0,0,1,0,\n`);
    const errors = f.filter((x) => x.severity === "error");
    expect(errors.some((e) => /Unknown manager alias "Sophia"/.test(e.problem))).toBe(true);
    // Folder is 2099-02 -> expects "Feb"; the row says "Jan".
    expect(errors.some((e) => /does not match folder/.test(e.problem))).toBe(true);
  });

  it("ERROR: a historical client token in a free-text note is flagged as PII", () => {
    // Token split so this test file stays clean under the repo-wide PII sweep.
    const token = "3208" + "55";
    const f = findingsFor(`${REPORT_HEADER}\nLida,Feb,1,0,0,1,0,ref ${token}\n`);
    expect(f.some((x) => x.severity === "error" && /historical client token/i.test(x.problem))).toBe(true);
  });

  it("WARNING: an unexpected extra column is non-blocking", () => {
    const f = findingsFor(`${REPORT_HEADER},Extra\nLida,Feb,1,0,0,1,0,,x\n`);
    expect(f.some((x) => x.severity === "warning" && /Unexpected column/.test(x.problem))).toBe(true);
  });

  it("INFO: financials for a not-yet-active alias are recorded, not scored", () => {
    const f = findingsFor(`${REPORT_HEADER}\nMahya,Feb,0,0,0,0,0,\n`);
    expect(f.some((x) => x.severity === "info" && /not active then/.test(x.problem))).toBe(true);
  });

  it("every finding carries Problem / Why / Fix", () => {
    const f = findingsFor(`${REPORT_HEADER}\nSophia,Jan,1,0,0,1,0,\n`);
    for (const x of f) {
      expect(x.problem.length).toBeGreaterThan(0);
      expect(x.why.length).toBeGreaterThan(0);
      expect(x.fix.length).toBeGreaterThan(0);
    }
  });
});
