/**
 * Plain (server- AND client-safe) period formatting. Kept out of the "use client"
 * PeriodPicker module so server components can import the real function rather than
 * a client-reference proxy.
 */

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-06" -> "Jun 2026". */
export function formatPeriodLabel(period: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  if (!m) return period;
  return `${MONTHS[Number(m[2])] ?? m[2]} ${m[1]}`;
}
