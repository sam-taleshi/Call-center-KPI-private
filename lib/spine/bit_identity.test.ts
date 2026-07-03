/**
 * BIT-IDENTITY PROOF — the period structure reproduces the H1 golden exactly.
 *
 * The frozen record (lib/engine/h1_backpay.test.ts) computes from the ORIGINAL
 * two CSVs via readH1Data(). This test computes the SAME numbers from the NEW
 * period-folder loader + the targets YAML, proving the relocation is lossless in
 * outcome, not just in bytes. If these ever diverge, the data spine is wrong —
 * do NOT touch the golden.
 */

import { describe, expect, it } from "vitest";
import { computeBackPay } from "@/lib/engine/score";
import { readH1Data } from "@/lib/ingest/h1";
import { BACKPAY_H1_SETTINGS, BACKPAY_MONTHS_MULTIPLIER } from "@/lib/config/defaults";
import { loadScoredH1Inputs } from "@/lib/spine/loader";
import { loadTargets } from "@/lib/spine/config";

const viaPeriods = computeBackPay(loadScoredH1Inputs(), loadTargets("2026-H1"), {
  multiplier: BACKPAY_MONTHS_MULTIPLIER,
});
const viaOriginal = computeBackPay(readH1Data(), BACKPAY_H1_SETTINGS, {
  multiplier: BACKPAY_MONTHS_MULTIPLIER,
});

describe("bit-identity: period structure == frozen H1 record", () => {
  const GOLDEN: Record<string, number> = { Lida: 1382.22, Lara: 1351.43, Radin: 1299.34 };

  for (const [name, total] of Object.entries(GOLDEN)) {
    it(`${name} back-pay total = $${total.toFixed(2)} via the new loader`, () => {
      const a = viaPeriods.agents.find((x) => x.name === name)!;
      expect(Math.abs(a.backpay_total - total)).toBeLessThanOrEqual(0.01);
    });
  }

  it("trio total = $4,032.99 via the new loader", () => {
    expect(Math.abs(viaPeriods.totalCost - 4032.99)).toBeLessThanOrEqual(0.01);
  });

  it("Radin ranks LAST via the new loader (the rigging is gone)", () => {
    const order = [...viaPeriods.agents].sort((a, b) => a.rank - b.rank).map((a) => a.name);
    expect(order).toEqual(["Lida", "Lara", "Radin"]);
  });

  it("per-agent totals match the original-CSV path exactly", () => {
    for (const a of viaPeriods.agents) {
      const b = viaOriginal.agents.find((x) => x.name === a.name)!;
      expect(a.backpay_total).toBeCloseTo(b.backpay_total, 10);
      expect(a.avg_score).toBeCloseTo(b.avg_score, 10);
    }
  });

  it("scores 15 agent-months (trio × Feb–Jun) from the period folders", () => {
    expect(loadScoredH1Inputs()).toHaveLength(15);
  });
});
