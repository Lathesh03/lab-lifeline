import { LocalTime } from "@/components/local-time";
import { formatDuration } from "@/lib/format";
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

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">What to reteach</h1>
        <p className="mt-2 max-w-2xl text-muted">
          These numbers come from lab reports. A hint guides the learner. The strongest hint is level 3, and it is still not the full answer.
        </p>
      </div>

      {stats.includesSampleData ? (
        <p className="rounded-2xl border border-[#e3c56a] bg-sample px-4 py-3 font-semibold" role="note">
          Sample data. These reports are made-up lab errors for the demo. They are not real learner records.
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-2xl bg-card px-4 py-3 font-semibold" role="status">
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
        <Stat label="Median time to I fixed it" value={formatDuration(stats.medianResolveMs)} />
      </dl>

      <section className="rounded-3xl border border-line bg-card p-5" aria-labelledby="reteach-heading">
        <h2 id="reteach-heading" className="font-serif text-2xl font-semibold">
          Reteach this week
        </h2>
        {reteach.length === 0 ? (
          <p className="mt-2 text-muted">No reports yet.</p>
        ) : (
          <p className="mt-2 text-lg">{reteach.join(" · ")}</p>
        )}
        <ol className="mt-4 grid gap-3">
          {stats.categories.map((item) => (
            <li key={item.category}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{item.category}</span>
                <span className="text-sm text-muted">
                  {item.count} {item.count === 1 ? "report" : "reports"}
                </span>
              </div>
              <div className="mt-1 h-3 rounded-full bg-paper" aria-hidden="true">
                <div className="h-3 rounded-full bg-teal" style={{ width: `${Math.max(8, (item.count / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="recent-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="recent-heading" className="font-serif text-2xl font-semibold">
            Recent reports
          </h2>
          <form action="/api/sample-data" method="post">
            <button className="min-h-11 rounded-full border border-ink px-4 py-2 text-sm font-semibold" type="submit">
              Reload sample data
            </button>
          </form>
        </div>
        <ul className="mt-3 grid gap-3">
          {reports.map((report) => (
            <li key={report.id} className="rounded-2xl border border-line bg-card px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{report.category}</span>
                <span className="text-sm text-muted">{report.learnerLabel}</span>
                {report.isSample ? (
                  <span className="rounded-full bg-sample px-2 py-0.5 text-xs font-semibold">Sample data</span>
                ) : null}
              </div>
              <p className="mt-1 text-sm leading-relaxed">{report.rawTextScrubbed}</p>
              <p className="mt-2 text-sm text-muted">
                Hint {report.hintLevelReached}
                {report.resolved ? " · fixed" : " · still open"}
                {" · "}
                <LocalTime iso={report.createdAt} />
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-3xl border border-line bg-card p-4">
      <dt className="text-sm font-semibold text-muted">{label}</dt>
      <dd className="mt-1 font-serif text-3xl font-semibold">{value}</dd>
      {detail ? <p className="mt-1 text-sm text-muted">{detail}</p> : null}
    </div>
  );
}
