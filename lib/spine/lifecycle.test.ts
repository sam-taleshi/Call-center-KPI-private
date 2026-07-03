/**
 * Agent lifecycle resolution (ARCHITECTURE v1.2 §B): departed / not-yet-started
 * agents are excluded from scoring for the periods outside their window; history
 * is otherwise unaffected.
 */

import { describe, expect, it } from "vitest";
import type { AgentLifecycle } from "@/lib/spine/types";
import { isActiveForPeriod, loadPeriodInputs } from "@/lib/spine/loader";
import { loadAgents } from "@/lib/spine/config";

function agent(alias: string, start: string, end: string | null = null): AgentLifecycle {
  return { alias, status: end ? "departed" : "active", start_period: start, end_period: end, note: null };
}

describe("isActiveForPeriod", () => {
  it("excludes before start_period", () => {
    expect(isActiveForPeriod(agent("Mahya", "2026-05"), "2026-04")).toBe(false);
    expect(isActiveForPeriod(agent("Mahya", "2026-05"), "2026-05")).toBe(true);
  });

  it("excludes after end_period (departed)", () => {
    const a = agent("Nima", "2026-01", "2026-03");
    expect(isActiveForPeriod(a, "2026-03")).toBe(true);
    expect(isActiveForPeriod(a, "2026-04")).toBe(false);
  });
});

describe("loader honors the lifecycle window", () => {
  it("real seed: the trio is active Feb–Jun, Mahya/Armin have no retention feed", () => {
    const agents = loadAgents();
    const feb = loadPeriodInputs("2026-02", agents).inputs.map((m) => m.key).sort();
    expect(feb).toEqual(["Lara", "Lida", "Radin"]);
  });

  it("a not-yet-started agent is dropped from scoring", () => {
    // Force Lida to start in 2026-07: she must vanish from 2026-02 scoring.
    const agents = loadAgents().map((a) =>
      a.alias === "Lida" ? { ...a, start_period: "2026-07" } : a,
    );
    const feb = loadPeriodInputs("2026-02", agents).inputs.map((m) => m.key).sort();
    expect(feb).toEqual(["Lara", "Radin"]);
    expect(feb).not.toContain("Lida");
  });

  it("a departed agent is dropped after end_period", () => {
    const agents = loadAgents().map((a) =>
      a.alias === "Radin" ? { ...a, status: "departed" as const, end_period: "2026-03" } : a,
    );
    const may = loadPeriodInputs("2026-05", agents).inputs.map((m) => m.key).sort();
    expect(may).not.toContain("Radin");
    expect(may).toEqual(["Lara", "Lida"]);
  });
});
