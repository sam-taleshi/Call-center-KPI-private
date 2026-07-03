/**
 * `npm run validate:data` — the human-facing merge-gate CLI (ARCHITECTURE v1.1 §F).
 *
 * Runs the pure validation pipeline (lib/spine/validateData.ts) over data/ and
 * prints every finding as a Problem / Why / Fix / Re-run block, grouped by
 * severity. Exit code 1 iff there is any Error-severity finding, so CI fails the
 * PR exactly when a human must act. Warnings and Info never block the merge.
 */

import { validateData, formatFinding } from "@/lib/spine/validateData";

function main(): void {
  const report = validateData();

  const order = { error: 0, warning: 1, info: 2 } as const;
  const sorted = [...report.findings].sort((a, b) => order[a.severity] - order[b.severity]);

  if (sorted.length === 0) {
    console.log("validate:data — no findings. All periods, ledgers, and the H1 golden are clean.");
  } else {
    for (const f of sorted) {
      console.log(formatFinding(f));
      console.log("");
    }
  }

  console.log(
    `validate:data — ${report.errors} error(s), ${report.warnings} warning(s), ${report.infos} info.`,
  );
  console.log(report.ok ? "RESULT: PASS (no errors block merge)." : "RESULT: FAIL (errors block merge).");

  process.exit(report.ok ? 0 : 1);
}

main();
