/**
 * Correction lineage (ARCHITECTURE v1.1 §E): a period gaining a v2 file MUST carry
 * a matching `kind: correction` annotation. The loader refuses to load otherwise.
 *
 * The integration case uses a throwaway period id (2099-01) with NO period.yml, so
 * listPeriodDirs() ignores it and no other test sees it; the folder is removed in
 * finally.
 */

import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadPeriodInputs } from "@/lib/spine/loader";
import { PERIODS_DIR } from "@/lib/spine/config";

const TMP = path.join(PERIODS_DIR, "2099-01");
const REPORT_HEADER =
  "Manager,Month,Total Deposit (USD),Total Withdrawal (USD),IB Withdrawal (USD),Net Deposit (USD),Total PNL (USD),Note";

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe("v2-without-annotation is refused", () => {
  it("loader throws when a v2 file exists with no correction annotation", () => {
    mkdirSync(TMP, { recursive: true });
    writeFileSync(path.join(TMP, "manager_report.csv"), `${REPORT_HEADER}\nLida,Jan,1,0,0,1,0,\n`);
    writeFileSync(path.join(TMP, "manager_report.v2.csv"), `${REPORT_HEADER}\nLida,Jan,1,0,0,1,0,\n`);

    expect(() => loadPeriodInputs("2099-01")).toThrow(/v2 correction file but no matching/);
  });

  it("loads normally (no throw) when there is no v2 file", () => {
    // The real 2026-02 period has no v2 file — it must load without complaint.
    expect(() => loadPeriodInputs("2026-02")).not.toThrow();
  });
});
