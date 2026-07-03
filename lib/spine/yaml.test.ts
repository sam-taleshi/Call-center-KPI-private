/**
 * Tests for the minimal YAML reader. Covers exactly the shapes the data/*.yml
 * files use, plus the failure modes (tabs, malformed lines).
 */

import { describe, expect, it } from "vitest";
import { parseYaml, parseYamlMap } from "@/lib/spine/yaml";

describe("parseYaml — scalars", () => {
  it("parses a flat map with typed scalars", () => {
    const doc = parseYamlMap(
      ["schema_version: 1", "status: final", "ok: true", "note: \"hello, world\"", "empty:"].join("\n"),
    );
    expect(doc).toEqual({ schema_version: 1, status: "final", ok: true, note: "hello, world", empty: null });
  });

  it("keeps bare strings that contain colons inside quotes and dashes", () => {
    const doc = parseYamlMap(["upload_ref: 817b1c6", "label: March desk-wide drop"].join("\n"));
    expect(doc.upload_ref).toBe("817b1c6");
    expect(doc.label).toBe("March desk-wide drop");
  });

  it("parses negative and decimal numbers", () => {
    const doc = parseYamlMap(["cap: 0.15", "floor: 60", "delta: -4000"].join("\n"));
    expect(doc).toEqual({ cap: 0.15, floor: 60, delta: -4000 });
  });
});

describe("parseYaml — nested maps", () => {
  it("parses a nested map value", () => {
    const doc = parseYamlMap(
      ["weights:", "  capital: 40", "  retention: 30", "mode: backpay_linear"].join("\n"),
    );
    expect(doc).toEqual({ weights: { capital: 40, retention: 30 }, mode: "backpay_linear" });
  });
});

describe("parseYaml — sequences", () => {
  it("parses a sequence of block maps (same-column style)", () => {
    const doc = parseYamlMap(
      [
        "agents:",
        "- alias: Lida",
        "  status: active",
        "  start_period: 2026-01",
        "- alias: Mahya",
        "  status: active",
        "  start_period: 2026-05",
        "  note: renamed 2026-05-18",
      ].join("\n"),
    );
    expect(doc.agents).toEqual([
      { alias: "Lida", status: "active", start_period: "2026-01" },
      { alias: "Mahya", status: "active", start_period: "2026-05", note: "renamed 2026-05-18" },
    ]);
  });

  it("parses a sequence of block maps (indented style)", () => {
    const doc = parseYamlMap(
      ["items:", "  - key: a", "    val: 1", "  - key: b", "    val: 2"].join("\n"),
    );
    expect(doc.items).toEqual([
      { key: "a", val: 1 },
      { key: "b", val: 2 },
    ]);
  });

  it("parses a sequence of scalars", () => {
    const doc = parseYamlMap(["months:", "  - Feb", "  - Mar", "  - Apr"].join("\n"));
    expect(doc.months).toEqual(["Feb", "Mar", "Apr"]);
  });

  it("parses a top-level sequence", () => {
    expect(parseYaml(["- 1", "- 2", "- 3"].join("\n"))).toEqual([1, 2, 3]);
  });
});

describe("parseYaml — comments and blanks", () => {
  it("ignores full-line comments and blank lines", () => {
    const doc = parseYamlMap(
      ["# header comment", "", "status: final", "  # indented comment", "upload_ref: abc"].join("\n"),
    );
    expect(doc).toEqual({ status: "final", upload_ref: "abc" });
  });
});

describe("parseYaml — failure modes", () => {
  it("rejects tabs", () => {
    expect(() => parseYaml("key:\n\tnested: 1")).toThrow(/tab/i);
  });

  it("rejects a non-map top level when a map is required", () => {
    expect(() => parseYamlMap("- 1\n- 2")).toThrow(/top-level map/);
  });

  it("returns null for an empty document", () => {
    expect(parseYaml("\n# only a comment\n")).toBeNull();
  });
});
