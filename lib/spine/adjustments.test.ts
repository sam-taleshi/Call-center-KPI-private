/**
 * Adjustments ledger: application to an OPEN period, and closed-period immunity.
 * (ARCHITECTURE v1.2 §A.)
 */

import { describe, expect, it } from "vitest";
import type { AgentMonthInput } from "@/lib/engine/types";
import type { PeriodMeta } from "@/lib/spine/types";
import { applyLedgerToPeriod, parseLedger } from "@/lib/spine/adjustments";

function input(alias: string, capital: number): AgentMonthInput {
  return {
    key: alias,
    name: alias,
    month: "Jul",
    monthly_salary: 1600,
    retained_capital: capital,
    clients_start: 100,
    active_clients_end: 90,
    reactivated: 10,
    redeposit_clients: 10,
    activity_composite: null,
    conduct_multiplier: 1.0,
  };
}

function meta(period: string, status: PeriodMeta["status"]): PeriodMeta {
  return { period, status, upload_ref: null, uploaded: null, notes: null, revised: false, schema_version: 1 };
}

const LEDGER = "manager_alias,amount_usd,origin_period,reason_code,note\nRadin,-4000,2026-05,chargeback,May chargeback settled\n";

describe("parseLedger", () => {
  it("parses a signed row with origin + reason", () => {
    const rows = parseLedger("2026-07", LEDGER);
    expect(rows).toEqual([
      {
        manager_alias: "Radin",
        amount_usd: -4000,
        origin_period: "2026-05",
        reason_code: "chargeback",
        note: "May chargeback settled",
        ledger_period: "2026-07",
      },
    ]);
  });
});

describe("application to an OPEN period", () => {
  it("adds the signed amount to the agent's retained capital", () => {
    const inputs = [input("Radin", 100_000), input("Lida", 80_000)];
    const ledger = parseLedger("2026-07", LEDGER);
    const { inputs: adjusted, appliedByAlias } = applyLedgerToPeriod(meta("2026-07", "preliminary"), inputs, ledger);

    const radin = adjusted.find((m) => m.key === "Radin")!;
    const lida = adjusted.find((m) => m.key === "Lida")!;
    expect(radin.retained_capital).toBe(96_000); // 100k − 4k
    expect(lida.retained_capital).toBe(80_000); // untouched
    expect(appliedByAlias.get("Radin")).toEqual([
      { amount_usd: -4000, origin_period: "2026-05", reason_code: "chargeback", note: "May chargeback settled" },
    ]);
  });

  it("no-ops when there are no rows", () => {
    const inputs = [input("Radin", 100_000)];
    const { inputs: out } = applyLedgerToPeriod(meta("2026-07", "preliminary"), inputs, []);
    expect(out[0]!.retained_capital).toBe(100_000);
  });
});

describe("closed-period immunity", () => {
  it("throws when a ledger row targets a FINAL period", () => {
    const inputs = [input("Radin", 100_000)];
    const ledger = parseLedger("2026-06", LEDGER);
    expect(() => applyLedgerToPeriod(meta("2026-06", "final"), inputs, ledger)).toThrow(
      /Closed-period immunity/,
    );
  });

  it("does NOT throw for a final period with no rows", () => {
    const inputs = [input("Radin", 100_000)];
    expect(() => applyLedgerToPeriod(meta("2026-06", "final"), inputs, [])).not.toThrow();
  });
});
