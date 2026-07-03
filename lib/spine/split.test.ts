/**
 * Lossless split proof: reassembling the per-period CSVs must equal the original
 * H1 CSVs row-for-row (order-independent), excluding the derived "H1 TOTAL" rows
 * and blank separators. This guarantees the relocation into data/periods/ dropped
 * nothing. The original two CSVs stay in the repo this sprint as the reference.
 */

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const DATA = path.join(process.cwd(), "data");
const PERIODS = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"];

/** Data rows of an original CSV, excluding blanks + "H1 TOTAL", as raw strings. */
function originalRows(file: string): string[] {
  const lines = readFileSync(path.join(DATA, file), "utf8").replace(/\r/g, "").split("\n");
  const out: string[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const raw = lines[i] ?? "";
    if (raw.trim() === "") continue;
    const cells = raw.split(",");
    const manager = (cells[0] ?? "").trim();
    const month = (cells[1] ?? "").trim();
    if (manager === "" || month === "" || month === "H1 TOTAL") continue;
    out.push(raw);
  }
  return out;
}

/** Data rows gathered from every period file of a given name. */
function reassembled(fileName: string): string[] {
  const out: string[] = [];
  for (const period of PERIODS) {
    const f = path.join(DATA, "periods", period, fileName);
    if (!existsSync(f)) continue;
    const lines = readFileSync(f, "utf8").replace(/\r/g, "").split("\n");
    for (let i = 1; i < lines.length; i += 1) {
      const raw = lines[i] ?? "";
      if (raw.trim() === "") continue;
      out.push(raw);
    }
  }
  return out;
}

describe("lossless split (period files reassemble to the originals)", () => {
  it("manager_report: reassembled == original (order-independent)", () => {
    expect(reassembled("manager_report.csv").sort()).toEqual(
      originalRows("Manager_Report_H1_2026.csv").sort(),
    );
  });

  it("manager_retention: reassembled == original (order-independent)", () => {
    expect(reassembled("manager_retention.csv").sort()).toEqual(
      originalRows("Manager_Retention_H1_2026.csv").sort(),
    );
  });

  it("headers of each period file match the original header exactly", () => {
    const repHeader = readFileSync(path.join(DATA, "Manager_Report_H1_2026.csv"), "utf8")
      .replace(/\r/g, "")
      .split("\n")[0];
    for (const period of PERIODS) {
      const h = readFileSync(path.join(DATA, "periods", period, "manager_report.csv"), "utf8")
        .replace(/\r/g, "")
        .split("\n")[0];
      expect(h).toBe(repHeader);
    }
  });

  it("January carries financials but no retention feed", () => {
    expect(existsSync(path.join(DATA, "periods", "2026-01", "manager_report.csv"))).toBe(true);
    expect(existsSync(path.join(DATA, "periods", "2026-01", "manager_retention.csv"))).toBe(false);
  });
});
