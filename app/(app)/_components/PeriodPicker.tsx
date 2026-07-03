"use client";

/**
 * Global period selector (ARCHITECTURE §1 shell, v1.2 §C: the calendar page is
 * deleted — this picker is the ONLY period surface). Top-right, URL-param
 * persisted (?period=YYYY-MM). Months carrying an annotation show a marker + a
 * tooltip, so a systemic event (e.g. March) is visible wherever the picker is.
 *
 * Selection is server-provided (the page reads ?period and passes `selected`), so
 * this component only navigates on change — no useSearchParams, no Suspense caveat.
 */

import { useRouter, usePathname } from "next/navigation";
import { formatPeriodLabel } from "./period-format";

export interface PickerPeriod {
  period: string; // YYYY-MM
  status: "preliminary" | "final";
  annotated: boolean;
  annotationLabel: string | null;
}

export { formatPeriodLabel };

export function PeriodPicker({
  periods,
  selected,
}: {
  periods: PickerPeriod[];
  selected: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const onChange = (period: string) => {
    const params = new URLSearchParams();
    params.set("period", period);
    router.replace(`${pathname}?${params.toString()}`);
  };

  const current = periods.find((p) => p.period === selected);

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <label className="flex items-center gap-2">
        <span className="text-xs uppercase tracking-wide text-slate-500">Period</span>
        <select
          value={selected}
          onChange={(e) => onChange(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-200 outline-none focus:border-slate-500"
        >
          {periods.map((p) => (
            <option key={p.period} value={p.period}>
              {formatPeriodLabel(p.period)}
              {p.annotated ? " ◆" : ""}
              {p.status === "preliminary" ? " · preliminary" : ""}
            </option>
          ))}
        </select>
      </label>
      {current?.annotated && current.annotationLabel ? (
        <span
          title={current.annotationLabel}
          className="text-xs text-amber-300/90"
        >
          ◆ {current.annotationLabel}
        </span>
      ) : null}
    </div>
  );
}
