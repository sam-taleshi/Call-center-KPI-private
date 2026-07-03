/**
 * /data — the data-health surface (ARCHITECTURE §2.5, v1.1 §D/§F, v1.2 §C).
 *
 * T2-A "spine only": leads with the Monthly Upload Checklist, then the periods
 * table (period · files · validation · status · revised · annotation), then a
 * per-period trust panel (separation of duties made visible), then the plain-
 * language GitHub-web upload how-to. Read-only; no writes, no auth. The global
 * PeriodPicker sits top-right and highlights the selected period.
 */

import { getAvailablePeriods, latestPeriod } from "@/lib/spine/periods";
import { PeriodPicker } from "@/app/(app)/_components/PeriodPicker";
import { formatPeriodLabel } from "@/app/(app)/_components/period-format";
import { FreshnessChip } from "@/app/(app)/_components/FreshnessChip";

export const dynamic = "force-dynamic";

const CHECKLIST = [
  ["Export", "Pull the clean monthly CSVs from the CRM (financials, retention)."],
  ["Verify", "Open each file; confirm the month and that aliases match the team."],
  ["Validate", "Run npm run validate:data locally — or rely on the PR check."],
  ["PR", "Drag the files into data/periods/YYYY-MM/ on GitHub; it opens a PR."],
  ["Merge", "Yasi reviews the green check and merges. Scores go live on deploy."],
];

export default function DataPage({
  searchParams,
}: {
  searchParams: { period?: string };
}) {
  const periods = getAvailablePeriods();
  const latest = latestPeriod() ?? "";
  const selected =
    periods.find((p) => p.period === searchParams.period)?.period ?? latest;
  const selectedMeta = periods.find((p) => p.period === selected);

  const pickerPeriods = periods.map((p) => ({
    period: p.period,
    status: p.status,
    annotated: p.annotation !== null,
    annotationLabel: p.annotation?.label ?? null,
  }));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <main className="mx-auto max-w-5xl px-6 py-8">
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-50">Data &amp; Uploads</h1>
            <p className="mt-1 text-sm text-slate-400">
              Is the data current, valid, and untampered? One folder per month, merged by PR.
            </p>
          </div>
          <PeriodPicker periods={pickerPeriods} selected={selected} />
        </header>

        {selectedMeta ? (
          <div className="mb-6">
            <FreshnessChip
              period={selectedMeta.period}
              status={selectedMeta.status}
              uploaded={selectedMeta.meta.uploaded}
            />
          </div>
        ) : null}

        {/* 1 — Monthly Upload Checklist (leads the page, v1.1 §F) */}
        <section className="mb-8 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
          <h2 className="text-sm font-semibold text-slate-100">Monthly upload checklist</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {CHECKLIST.map(([step, detail], i) => (
              <li key={step} className="flex gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-700 text-xs text-slate-400">
                  {i + 1}
                </span>
                <span>
                  <span className="font-medium text-slate-200">{step}.</span>{" "}
                  <span className="text-slate-400">{detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* 2 — Periods table */}
        <section className="mb-8">
          <h2 className="mb-3 text-sm font-semibold text-slate-100">Periods</h2>
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full min-w-[46rem] text-sm">
              <thead className="bg-slate-900/60 text-slate-400">
                <tr className="text-left">
                  <th className="px-3 py-2 font-medium">Period</th>
                  <th className="px-3 py-2 font-medium">Files</th>
                  <th className="px-3 py-2 font-medium">Validation</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Revised</th>
                  <th className="px-3 py-2 font-medium">Annotation</th>
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => (
                  <tr
                    key={p.period}
                    className={`border-t border-slate-800/70 ${
                      p.period === selected ? "bg-slate-800/40" : ""
                    }`}
                  >
                    <td className="px-3 py-2 font-medium text-slate-100">
                      {formatPeriodLabel(p.period)}
                    </td>
                    <td className="px-3 py-2 text-slate-400">{p.files.length}</td>
                    <td className="px-3 py-2">
                      {p.validation === "pass" ? (
                        <span className="text-emerald-300">✓ pass</span>
                      ) : (
                        <span className="text-rose-300">✕ error</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={
                          p.status === "final" ? "text-slate-300" : "text-amber-300"
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-400">
                      {p.revised ? <span className="text-amber-300">revised</span> : "—"}
                    </td>
                    <td className="px-3 py-2 text-slate-400">
                      {p.annotation ? (
                        <span title={p.annotation.note} className="text-amber-300/90">
                          ◆ {p.annotation.label}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3 — Trust panel for the selected period (separation of duties, v1.1 §D) */}
        {selectedMeta ? (
          <section className="mb-8 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
            <h2 className="text-sm font-semibold text-slate-100">
              Trust &amp; provenance · {formatPeriodLabel(selectedMeta.period)}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Uploaded by the PR author · Approved by the merger · Calculated automatically ·
              Not manually editable.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Separation of duties: one person opens the PR, a different person merges, the
              engine scores — no single person controls input, approval, and outcome.
              {selectedMeta.meta.upload_ref
                ? ` Upload ref ${selectedMeta.meta.upload_ref}.`
                : ""}
            </p>
          </section>
        ) : null}

        {/* 4 — How monthly upload works (GitHub web flow, v1.2 §C) */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/30 p-4 text-sm leading-relaxed text-slate-400">
          <h2 className="text-sm font-semibold text-slate-100">How monthly upload works</h2>
          <p className="mt-2">
            No git knowledge needed. On GitHub, open{" "}
            <code className="rounded bg-slate-800 px-1 text-slate-300">data/periods/</code>,
            create a folder named for the month (e.g.{" "}
            <code className="rounded bg-slate-800 px-1 text-slate-300">2026-07</code>), and drag
            the month&apos;s CSV files into it in the browser. GitHub automatically creates a
            branch and a pull request.
          </p>
          <p className="mt-2">
            The PR runs the validation check. If it turns red, open it and read the first error
            line — it states <span className="text-slate-300">Problem → Why → How to fix</span>.
            Fix the file, re-upload, and the check re-runs. When it&apos;s green, Yasi merges and
            the new month goes live. Never edit or delete a file that&apos;s already merged — add a
            v2 file plus an annotation instead (see the Monthly Upload Guide).
          </p>
        </section>
      </main>
    </div>
  );
}
