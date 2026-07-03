/**
 * Data-freshness chip (ARCHITECTURE §0.5): "Data through {period} · {status} ·
 * uploaded {date}". A pure presentational component — appears on /h2 and /data,
 * NEVER on /overview (the frozen H1 record has no live freshness state).
 */

import { formatPeriodLabel } from "./period-format";

export function FreshnessChip({
  period,
  status,
  uploaded,
}: {
  period: string;
  status: "preliminary" | "final";
  uploaded: string | null;
}) {
  const tone =
    status === "final"
      ? "border-emerald-500/40 text-emerald-300"
      : "border-amber-500/40 text-amber-300";
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border ${tone} bg-slate-900/60 px-3 py-1 text-xs`}
    >
      <span aria-hidden className="text-[0.6rem]">●</span>
      Data through {formatPeriodLabel(period)} · {status}
      {uploaded ? ` · uploaded ${uploaded}` : ""}
    </span>
  );
}
