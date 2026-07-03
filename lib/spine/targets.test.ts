/**
 * Period/target resolution + the config-parity guard. The committed targets YAML
 * must map bit-identically to the engine's config defaults — that parity is what
 * makes the period path reproduce the golden.
 */

import { describe, expect, it } from "vitest";
import { BACKPAY_H1_SETTINGS, DEFAULT_ENGINE_SETTINGS } from "@/lib/config/defaults";
import { loadTargets, settingsForPeriod, targetsIdForPeriod } from "@/lib/spine/config";

describe("targetsIdForPeriod", () => {
  it("maps H1 months to 2026-H1 and H2 months to 2026-H2", () => {
    expect(targetsIdForPeriod("2026-01")).toBe("2026-H1");
    expect(targetsIdForPeriod("2026-06")).toBe("2026-H1");
    expect(targetsIdForPeriod("2026-07")).toBe("2026-H2");
    expect(targetsIdForPeriod("2026-12")).toBe("2026-H2");
  });

  it("throws on a malformed period", () => {
    expect(() => targetsIdForPeriod("2026")).toThrow();
  });
});

describe("targets YAML == config defaults (bit-identity precondition)", () => {
  it("2026-H1.yml deep-equals BACKPAY_H1_SETTINGS", () => {
    expect(loadTargets("2026-H1")).toEqual(BACKPAY_H1_SETTINGS);
  });

  it("2026-H2.yml deep-equals DEFAULT_ENGINE_SETTINGS", () => {
    expect(loadTargets("2026-H2")).toEqual(DEFAULT_ENGINE_SETTINGS);
  });

  it("every H1 period resolves to the back-pay (linear, placeholder) settings", () => {
    for (const p of ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]) {
      const s = settingsForPeriod(p);
      expect(s.mode).toBe("backpay_linear");
      expect(s.TARGET_CAPITAL).toBe(150_000);
      expect(s.TARGET_ENGAGE).toBe(50);
    }
  });
});
