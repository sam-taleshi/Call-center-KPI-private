/**
 * Drilldown translation completeness (ARCHITECTURE v1.2 §D): every column key that
 * the loader can emit — across every period CSV and the adjustments ledger — must
 * have a plain-language entry in column_labels.yml. Add a label before a column.
 */

import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/ingest/parseCsv";
import { normalizeHeader } from "@/lib/spine/csv";
import { loadColumnLabels, DATA_DIR, PERIODS_DIR, listPeriodDirs } from "@/lib/spine/config";

/** All normalized column keys present across every data CSV. */
function allCsvKeys(): Set<string> {
  const keys = new Set<string>();
  const addHeaders = (file: string) => {
    if (!existsSync(file)) return;
    const parsed = parseCsv(readFileSync(file, "utf8"));
    for (const col of parsed.columns) {
      const k = normalizeHeader(col);
      if (k !== "") keys.add(k);
    }
  };
  for (const period of listPeriodDirs()) {
    addHeaders(path.join(PERIODS_DIR, period, "manager_report.csv"));
    addHeaders(path.join(PERIODS_DIR, period, "manager_retention.csv"));
  }
  const adjDir = path.join(DATA_DIR, "adjustments");
  if (existsSync(adjDir)) {
    for (const f of readdirSync(adjDir)) {
      if (f.endsWith(".csv")) addHeaders(path.join(adjDir, f));
    }
  }
  return keys;
}

describe("column_labels.yml completeness", () => {
  const labels = loadColumnLabels();
  const keys = [...allCsvKeys()].sort();

  it("every CSV column key has a label + definition", () => {
    const missing = keys.filter((k) => !labels.has(k));
    expect(missing).toEqual([]);
  });

  it("each label entry has non-empty label and definition text", () => {
    for (const [key, entry] of labels) {
      expect(entry.label.length, key).toBeGreaterThan(0);
      expect(entry.definition.length, key).toBeGreaterThan(0);
    }
  });

  it("covers the money + retention keys the engine reads", () => {
    for (const k of ["net_deposit_usd", "active_clients_end_of_month", "reactivated_clients"]) {
      expect(labels.has(k), k).toBe(true);
    }
  });
});
