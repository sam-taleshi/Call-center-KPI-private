/**
 * Scoring API shape + the AUTH SEAM. getAgentHistory(alias) returns ONLY that
 * alias's rows (no peer absolutes); getManagerView() is the explicit peer surface.
 * Desk history is a MEDIAN with n. Snapshots carry full provenance.
 */

import { describe, expect, it } from "vitest";
import { getAgentHistory, getDeskHistory, getManagerView } from "@/lib/spine/history";
import { engineVersion } from "@/lib/spine/config";

describe("getDeskHistory — median with n (v1.1 §C)", () => {
  const desk = getDeskHistory();
  it("returns the five scored H1 months (Feb–Jun)", () => {
    expect(desk.map((d) => d.period)).toEqual(["2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]);
  });
  it("each desk month carries n = 3 and a median score", () => {
    for (const d of desk) {
      expect(d.n).toBe(3);
      expect(typeof d.median_score).toBe("number");
    }
  });
  it("marks March as a systemic event from annotations.yml", () => {
    const march = desk.find((d) => d.period === "2026-03")!;
    expect(march.systemic_event).toBe(true);
    expect(march.annotation?.kind).toBe("systemic_event");
  });
});

describe("getAgentHistory — auth seam", () => {
  const lida = getAgentHistory("Lida");
  it("returns only the requested alias's rows", () => {
    expect(lida.length).toBe(5);
    expect(new Set(lida.map((m) => m.alias))).toEqual(new Set(["Lida"]));
  });
  it("never leaks a peer's row", () => {
    for (const m of lida) expect(m.alias).toBe("Lida");
    expect(getAgentHistory("Radin").every((m) => m.alias === "Radin")).toBe(true);
  });
  it("carries a full calculation snapshot (v1.1 §D)", () => {
    const feb = lida.find((m) => m.period === "2026-02")!;
    expect(feb.snapshot.engine_version).toBe(engineVersion());
    expect(feb.snapshot.targets_file).toBe("2026-H1");
    expect(feb.snapshot.input_version).toBe("v1");
    expect(feb.snapshot.input_file).toContain("data/periods/2026-02/manager_report.csv");
    expect(feb.snapshot.upload_ref).toBe("855dbfc");
  });
  it("exposes lifecycle status, a status chip, and (empty) adjustments for closed periods", () => {
    const feb = lida.find((m) => m.period === "2026-02")!;
    expect(feb.lifecycle_status).toBe("active");
    expect(feb.period_status).toBe("final");
    expect(["good", "watch", "bad"]).toContain(feb.status_chip.band);
    expect(feb.adjustments_applied).toEqual([]); // final period — immune
    expect(feb.capital_input_effective).toBe(feb.capital_input_base);
  });
});

describe("getManagerView — explicit peer-absolute surface", () => {
  const view = getManagerView();
  it("returns every agent per period (the manager granularity)", () => {
    const march = view.find((p) => p.period === "2026-03")!;
    expect(march.agents.map((a) => a.alias).sort()).toEqual(["Lara", "Lida", "Radin"]);
  });
  it("agrees with the frozen golden ranking (Lida Feb ~ 99.9)", () => {
    const feb = view.find((p) => p.period === "2026-02")!;
    const lida = feb.agents.find((a) => a.alias === "Lida")!;
    expect(Math.abs(lida.final_score - 99.9)).toBeLessThanOrEqual(0.1);
  });
});
