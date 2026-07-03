/**
 * getAvailablePeriods() — folder presence + period.yml status + validation state,
 * the list the PeriodPicker and /data table render.
 */

import { readdirSync, existsSync } from "node:fs";
import path from "node:path";
import {
  PERIODS_DIR,
  listPeriodDirs,
  loadAgents,
  loadAnnotations,
  loadPeriodMeta,
  annotationForPeriod,
} from "@/lib/spine/config";
import { periodValidationState } from "@/lib/spine/validateData";
import type { Period } from "@/lib/spine/types";

export function getAvailablePeriods(): Period[] {
  const agents = loadAgents();
  const annotations = loadAnnotations();
  return listPeriodDirs().map((period) => {
    const meta = loadPeriodMeta(period);
    const dir = path.join(PERIODS_DIR, period);
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".csv") || f.endsWith(".yml"))
      .sort();
    const hasRetention = existsSync(path.join(dir, "manager_retention.csv"));
    return {
      period,
      status: meta.status,
      files,
      hasRetention,
      validation: periodValidationState(period, agents),
      revised: meta.revised,
      annotation: annotationForPeriod(period, annotations),
      meta,
    };
  });
}

/** The latest loaded period (default selection for the PeriodPicker). */
export function latestPeriod(): string | null {
  const dirs = listPeriodDirs();
  return dirs.length > 0 ? dirs[dirs.length - 1]! : null;
}
