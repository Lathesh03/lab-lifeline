import type { DashboardStats, ErrorReport } from "@/lib/types";

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  const left = sorted[mid - 1];
  const right = sorted[mid];
  if (left === undefined || right === undefined) return null;
  return (left + right) / 2;
}

export function dashboardFromReports(reports: ErrorReport[]): DashboardStats {
  const resolved = reports.filter((report) => report.resolved && report.resolvedAt);
  const resolvedWithoutStrongest = reports.filter(
    (report) => report.resolved && report.hintLevelReached <= 2,
  );
  const durations = resolved
    .map((report) => Date.parse(report.resolvedAt as string) - Date.parse(report.createdAt))
    .filter((value) => Number.isFinite(value) && value >= 0);
  const counts = new Map<string, number>();
  for (const report of reports) {
    counts.set(report.category, (counts.get(report.category) ?? 0) + 1);
  }
  const categories = [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
  const percent =
    reports.length === 0
      ? 0
      : Math.round((resolvedWithoutStrongest.length / reports.length) * 1000) / 10;
  return {
    totalReports: reports.length,
    resolvedCount: resolved.length,
    resolvedAtHint1Or2Percent: percent,
    medianResolveMs: median(durations),
    categories,
    includesSampleData: reports.some((report) => report.isSample),
  };
}

export function sampleDataNotice(reports: { isSample: boolean }[]): string | null {
  if (!reports.some((report) => report.isSample)) return null;
  if (reports.every((report) => report.isSample)) {
    return "Sample data. These reports are made-up lab errors for the demo. They are not real learner records.";
  }
  return "Sample data. Some reports in the totals are made-up lab errors for the demo. The other reports are from this site.";
}
