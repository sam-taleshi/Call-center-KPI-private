/**
 * Minimal YAML reader (dependency-free), in the same spirit as the hand-rolled
 * CSV parser (lib/ingest/parseCsv.ts): the team deliberately avoids parser deps.
 *
 * Supported subset (everything the data/*.yml + targets/*.yml files use):
 *   - block maps:            key: value  /  key:\n  nested: value
 *   - block sequences:       key:\n  - item   (items are scalars or block maps)
 *   - scalars:               numbers, true/false, null/~, quoted + bare strings
 *   - full-line comments (# ...) and blank lines
 *
 * NOT supported (and intentionally never used in our files): flow collections
 * ([a, b] / {a: 1}), anchors/aliases, multi-line/block scalars (>, |), inline
 * comments after a value. Indentation is spaces only (tabs are rejected). Keeping
 * the input inside this subset is a documented working rule; parseYaml throws with
 * a line number on anything it cannot represent, so drift fails loudly.
 */

export type YamlValue =
  | string
  | number
  | boolean
  | null
  | YamlValue[]
  | { [k: string]: YamlValue };

interface Line {
  indent: number;
  content: string;
  /** 1-based source line number, for error messages. */
  n: number;
}

function tokenize(text: string): Line[] {
  const out: Line[] = [];
  const raw = text.replace(/\r/g, "").split("\n");
  raw.forEach((line, i) => {
    if (line.includes("\t")) {
      throw new Error(`YAML line ${i + 1}: tabs are not allowed for indentation`);
    }
    const trimmedRight = line.replace(/\s+$/, "");
    const withoutIndent = trimmedRight.replace(/^ +/, "");
    if (withoutIndent === "" || withoutIndent.startsWith("#")) return; // blank / comment
    const indent = trimmedRight.length - withoutIndent.length;
    out.push({ indent, content: withoutIndent, n: i + 1 });
  });
  return out;
}

function parseScalar(raw: string, n: number): YamlValue {
  const s = raw.trim();
  if (s === "" || s === "~" || s === "null") return null;
  if (s === "true") return true;
  if (s === "false") return false;
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    const inner = s.slice(1, -1);
    return s[0] === '"' ? inner.replace(/\\"/g, '"').replace(/\\n/g, "\n") : inner;
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const num = Number(s);
    if (!Number.isFinite(num)) throw new Error(`YAML line ${n}: bad number "${s}"`);
    return num;
  }
  return s; // bare string
}

/** Split "key: value" at the FIRST unquoted colon; returns null if no colon. */
function splitKey(content: string): { key: string; rest: string } | null {
  let quote: string | null = null;
  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ":" && (i + 1 >= content.length || content[i + 1] === " ")) {
      return { key: content.slice(0, i).trim(), rest: content.slice(i + 1).trim() };
    }
  }
  return null;
}

interface Parser {
  lines: Line[];
  i: number;
}

/** Parse a block (map or sequence) whose members are indented >= `minIndent`. */
function parseBlock(p: Parser, minIndent: number): YamlValue {
  const first = p.lines[p.i];
  if (!first) return null;
  return first.content.startsWith("- ") || first.content === "-"
    ? parseSequence(p, first.indent, minIndent)
    : parseMap(p, first.indent, minIndent);
}

function parseSequence(p: Parser, indent: number, minIndent: number): YamlValue[] {
  if (indent < minIndent) return [];
  const items: YamlValue[] = [];
  while (p.i < p.lines.length) {
    const line = p.lines[p.i];
    if (!line || line.indent < indent) break;
    if (line.indent > indent) throw new Error(`YAML line ${line.n}: unexpected indent in sequence`);
    if (!(line.content.startsWith("- ") || line.content === "-")) break;

    const after = line.content === "-" ? "" : line.content.slice(2).trim();
    const kv = after === "" ? null : splitKey(after);
    if (kv) {
      // Block map whose first key sits on the "- " line (inline). Subsequent
      // keys are indented to align under `after`'s column.
      const inlineIndent = indent + (line.content.length - after.length);
      const map: { [k: string]: YamlValue } = {};
      assignKey(p, map, kv, inlineIndent, line.n);
      while (p.i < p.lines.length) {
        const next = p.lines[p.i];
        if (!next || next.indent !== inlineIndent || next.content.startsWith("- ")) break;
        const nkv = splitKey(next.content);
        if (!nkv) break;
        assignKey(p, map, nkv, inlineIndent, next.n);
      }
      items.push(map);
    } else if (after === "") {
      // Nested block under the dash.
      p.i += 1;
      const child = p.lines[p.i];
      if (child && child.indent > indent) items.push(parseBlock(p, indent + 1));
      else items.push(null);
    } else {
      items.push(parseScalar(after, line.n));
      p.i += 1;
    }
  }
  return items;
}

function parseMap(p: Parser, indent: number, minIndent: number): { [k: string]: YamlValue } {
  if (indent < minIndent) return {};
  const map: { [k: string]: YamlValue } = {};
  while (p.i < p.lines.length) {
    const line = p.lines[p.i];
    if (!line || line.indent < indent) break;
    if (line.indent > indent) throw new Error(`YAML line ${line.n}: unexpected indent in map`);
    if (line.content.startsWith("- ")) break;
    const kv = splitKey(line.content);
    if (!kv) throw new Error(`YAML line ${line.n}: expected "key: value"`);
    assignKey(p, map, kv, indent, line.n);
  }
  return map;
}

function assignKey(
  p: Parser,
  map: { [k: string]: YamlValue },
  kv: { key: string; rest: string },
  indent: number,
  n: number,
): void {
  if (kv.rest !== "") {
    map[kv.key] = parseScalar(kv.rest, n);
    p.i += 1;
    return;
  }
  // Value is a nested block on the following, more-indented lines.
  p.i += 1;
  const next = p.lines[p.i];
  if (next && next.indent > indent) {
    map[kv.key] = parseBlock(p, indent + 1);
  } else if (next && next.indent === indent && next.content.startsWith("- ")) {
    // Sequence indented at the SAME column as its key (common YAML style).
    map[kv.key] = parseSequence(p, indent, indent);
  } else {
    map[kv.key] = null;
  }
}

/** Parse a YAML document (our subset) into a plain JS value. */
export function parseYaml(text: string): YamlValue {
  const lines = tokenize(text);
  if (lines.length === 0) return null;
  const p: Parser = { lines, i: 0 };
  const value = parseBlock(p, 0);
  if (p.i < lines.length) {
    const l = lines[p.i];
    throw new Error(`YAML line ${l?.n}: could not parse (unexpected structure)`);
  }
  return value;
}

/** Parse and assert the document is a string-keyed map. */
export function parseYamlMap(text: string): { [k: string]: YamlValue } {
  const v = parseYaml(text);
  if (v === null || typeof v !== "object" || Array.isArray(v)) {
    throw new Error("YAML: expected a top-level map");
  }
  return v;
}
