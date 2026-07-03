/**
 * /h2 — the H2 design lab. Now fed by the DATA SPINE (period folders + targets
 * YAML) instead of the fixed H1 loader — same numbers (bit-identical), new data
 * path. The progressive PREVIEW still runs on the H1 trio's avg scores (§8
 * precondition 1: real H2 needs recalibrated live data). /overview is untouched.
 */

import { computeBackPay } from "@/lib/engine/score";
import { loadScoredH1Inputs } from "@/lib/spine/loader";
import { loadTargets } from "@/lib/spine/config";
import { getAvailablePeriods, latestPeriod } from "@/lib/spine/periods";
import {
  BACKPAY_MONTHS_MULTIPLIER,
  CAP_PCT_OPTIONS,
  CURVE_P_OPTIONS,
  H2_FORWARD_SETTINGS,
} from "@/lib/config/defaults";
import { H2View } from "./H2View";

export const dynamic = "force-dynamic";

export default function H2Page({
  searchParams,
}: {
  searchParams: { period?: string };
}) {
  // Available scored data = the H1 trio, loaded from the period structure.
  const bp = computeBackPay(loadScoredH1Inputs(), loadTargets("2026-H1"), {
    multiplier: BACKPAY_MONTHS_MULTIPLIER,
  });

  const agents = bp.agents.map((a) => ({
    name: a.name,
    avgScore: a.avg_score,
    salary: a.monthly_salary,
  }));

  const forward = {
    floor: H2_FORWARD_SETTINGS.FLOOR,
    capOptions: [...CAP_PCT_OPTIONS],
    curveOptions: [...CURVE_P_OPTIONS],
    payoutAuthorized: H2_FORWARD_SETTINGS.payout_authorized ?? false,
    concentrationEnabled: H2_FORWARD_SETTINGS.concentration_cap_enabled ?? false,
    concCapPct: H2_FORWARD_SETTINGS.CONC_CAP_PCT ?? 0.25,
    conductPipelineEnabled: H2_FORWARD_SETTINGS.conduct_pipeline_enabled ?? false,
    targetCapital: H2_FORWARD_SETTINGS.TARGET_CAPITAL,
    targetEngage: H2_FORWARD_SETTINGS.TARGET_ENGAGE,
  };

  const periods = getAvailablePeriods();
  const latest = latestPeriod() ?? "";
  const selected = periods.find((p) => p.period === searchParams.period)?.period ?? latest;
  const selectedMeta = periods.find((p) => p.period === selected);
  const pickerPeriods = periods.map((p) => ({
    period: p.period,
    status: p.status,
    annotated: p.annotation !== null,
    annotationLabel: p.annotation?.label ?? null,
  }));

  const currency = process.env.NEXT_PUBLIC_CURRENCY ?? "USD";
  return (
    <H2View
      agents={agents}
      forward={forward}
      currency={currency}
      periods={pickerPeriods}
      selected={selected}
      freshness={
        selectedMeta
          ? {
              period: selectedMeta.period,
              status: selectedMeta.status,
              uploaded: selectedMeta.meta.uploaded,
            }
          : null
      }
    />
  );
}
