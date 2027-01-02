import { LocalTime } from "@/components/local-time";
import { RemoveReportButton } from "@/components/remove-report-button";
import { formatDuration } from "@/lib/format";
import { hiddenReportsNote, recentReports } from "@/lib/reports";
import { sampleDataNotice } from "@/lib/stats";
import type { DashboardStats, ErrorReport } from "@/lib/types";

export function DashboardView({
  stats,
  reports,
  notice,
}: {
  stats: DashboardStats;
  reports: ErrorReport[];
  notice: string | null;
}) {
  const max = stats.categories[0]?.count ?? 1;
  const reteach = stats.categories.slice(0, 3).map((item) => item.category);
  const sampleNotice = sampleDataNotice(reports);
  const recent = recentReports(reports);
  const recentNote = hiddenReportsNote(recent.hiddenCount);

  return (
    <div className="grid gap-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-teal-dark">Instructor dashboard</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">What to reteach</h1>
        <p className="mt-2 max-w-2xl leading-relaxed text-muted">
          These numbers come from lab reports. A hint guides the learner. The strongest hint is level 3, and it is still not the full answer.
        </p>
      </div>

      {sampleNotice ? (
        <p className="rounded-2xl border border-sample-line bg-sample px-4 py-3 font-semibold" role="note">
          {sampleNotice}
        </p>
      ) : null}
      {notice ? (
        <p className="surface-card rounded-2xl px-4 py-3 font-semibold" role="status">
          {notice}
        </p>
      ) : null}

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Reports" value={String(stats.totalReports)} />
        <Stat label="Resolved" value={String(stats.resolvedCount)} />
        <Stat
          label="Resolved at hint 1 or 2"
          value={`${stats.resolvedAtHint1Or2Percent}%`}
          detail="Share of all reports fixed without the strongest hint."
        />
        <Stat
          label="Median time to I fixed it"
          value={stats.medianResolveMs === null ? "—" : formatDuration(stats.medianResolveMs)}
          detail={stats.medianResolveMs === null ? "Not enough resolved reports yet." : undefined}
        />
      </dl>

      <section className="surface-card rounded-3xl p-5 sm:p-6" aria-labelledby="reteach-heading">
        <h2 id="reteach-heading" className="font-serif text-2xl font-semibold">
          Reteach this week
        </h2>
        {reteach.length === 0 ? (
          <p className="mt-2 text-muted">No reports yet.</p>
        ) : (
          <p className="mt-2 text-lg">{reteach.join(" · ")}</p>
        )}
        {stats.categories.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-hint px-4 py-5 text-muted">The bar list fills in after the first lab report.</p>
        ) : (
          <ol className="mt-5 grid gap-4">
            {stats.categories.map((item) => (
              <li key={item.category}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{item.category}</span>
                  <span className="text-sm text-muted">
                    {item.count} {item.count === 1 ? "report" : "reports"}
                  </span>
                </div>
                <div className="mt-2 h-3 overflow-hidden rounded-full bg-hint" aria-hidden="true">
                  <div
                    className="h-3 rounded-full bg-bar"
                    style={{ width: `${Math.max(8, (item.count / max) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="recent-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="recent-heading" className="font-serif text-2xl font-semibold">
            Recent reports
          </h2>
          <form action="/api/sample-data" method="post">
            <button className="btn-ghost px-4 py-2 text-sm" type="submit">
              Reload sample data
            </button>
          </form>
        </div>
        {reports.length === 0 ? (
          <p className="surface-card mt-3 rounded-2xl px-4 py-5 text-muted">
            No reports yet. Learner pastes will show up here.
          </p>
        ) : (
          <>
            {recentNote ? <p className="mt-2 text-sm text-muted">{recentNote}</p> : null}
            <ul className="mt-3 grid gap-3">
              {recent.shown.map((report) => (
                <li key={report.id} className="surface-card min-w-0 rounded-2xl px-4 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{report.category}</span>
                      <span className="pill bg-hint text-muted">{report.learnerLabel}</span>
                      {report.isSample ? <span className="pill bg-sample text-ink">Sample data</span> : null}
                      <span className={`pill ${report.resolved ? "bg-good-bg text-good" : "bg-hint text-muted"}`}>
                        {report.resolved ? "Fixed" : "Still open"}
                      </span>
                    </div>
                    <RemoveReportButton reportId={report.id} />
                  </div>
                  <p className="report-snippet mt-2">{report.rawTextScrubbed}</p>
                  <p className="mt-2 text-sm text-muted">
                    Hint {report.hintLevelReached}
                    {" · "}
                    <LocalTime iso={report.createdAt} />
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="surface-card flex h-full flex-col rounded-3xl p-4">
      <div className="mb-3 h-1 w-10 rounded-full bg-bar" aria-hidden="true" />
      <dt className="text-sm font-semibold text-muted">{label}</dt>
      <dd className="mt-1 font-serif text-3xl font-semibold tracking-tight break-words">{value}</dd>
      {detail ? <p className="mt-1 text-sm leading-relaxed text-muted">{detail}</p> : null}
    </div>
  );
}
