/**
 * Period-CSV reader: wraps the dependency-free parseCsv (lib/ingest/parseCsv) and
 * keys each row by a NORMALIZED column key. The period files keep the original
 * human headers ("Net Deposit (USD)"); normalizeHeader turns those into stable
 * machine keys ("net_deposit_usd") that the loader reads and that column_labels.yml
 * translates back to plain language. Header normalization is the single source of
 * truth shared by the loader, the validator, and the column-label completeness test.
 */

import { parseCsv } from "@/lib/ingest/parseCsv";

/** "Net Deposit (USD)" -> "net_deposit_usd". Lowercase; non-alnum runs -> "_". */
export function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export interface KeyedRow {
  line: number; // source line number
  rec: Record<string, string>; // normalized key -> cell (missing -> "")
  cellCount: number;
}

export interface KeyedCsv {
  keys: string[]; // normalized column keys, in column order
  rows: KeyedRow[];
}

/** Parse a period CSV and key rows by normalized header. */
export function readKeyedCsv(text: string): KeyedCsv {
  const parsed = parseCsv(text);
  const keys = parsed.columns.map(normalizeHeader);
  const rows: KeyedRow[] = parsed.rows.map(({ lineNumber, cells }) => {
    const rec: Record<string, string> = {};
    keys.forEach((k, i) => {
      rec[k] = (cells[i] ?? "").trim();
    });
    return { line: lineNumber, rec, cellCount: cells.length };
  });
  return { keys, rows };
}
