import type { ErrorReport } from "@/lib/types";

/** How many recent rows the learner and instructor lists show. Older rows stay in the totals. */
export const RECENT_REPORT_LIMIT = 8;

export function recentReports(
  reports: ErrorReport[],
  limit = RECENT_REPORT_LIMIT,
): { shown: ErrorReport[]; hiddenCount: number } {
  return {
    shown: reports.slice(0, limit),
    hiddenCount: Math.max(0, reports.length - limit),
  };
}

export function hiddenReportsNote(hiddenCount: number): string | null {
  if (hiddenCount <= 0) return null;
  if (hiddenCount === 1) return "1 older report is not listed here.";
  return `${hiddenCount} older reports are not listed here.`;
}
