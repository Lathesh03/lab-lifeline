"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RemoveReportButton } from "@/components/remove-report-button";
import { formatCoachText } from "@/lib/format";
import { hiddenReportsNote, recentReports } from "@/lib/reports";
import { SAMPLE_ERRORS } from "@/lib/sample-errors";
import { MAX_INPUT_CHARS } from "@/lib/scrub";
import type { ErrorReport, Topic } from "@/lib/types";

type HintPayload = {
  report: ErrorReport;
  mock: boolean;
  redacted: string[];
  error?: string;
};

const HINT_STEPS = [1, 2, 3] as const;

export function LearnerStudio({ initialReports }: { initialReports: ErrorReport[] }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [topic, setTopic] = useState<Topic | "">("");
  const [report, setReport] = useState<ErrorReport | null>(null);
  const [mock, setMock] = useState(false);
  const [redacted, setRedacted] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"explain" | "stronger" | "fixed" | null>(null);
  const [fixedMessage, setFixedMessage] = useState<string | null>(null);

  async function explain() {
    setError(null);
    setFixedMessage(null);
    setPending("explain");
    try {
      const response = await fetch("/api/hint", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, topic: topic || null }),
      });
      const payload = (await response.json()) as HintPayload;
      if (!response.ok) {
        setError(payload.error ?? "The hint could not be created.");
        return;
      }
      setReport(payload.report);
      setMock(payload.mock);
      setRedacted(payload.redacted);
      router.refresh();
    } catch {
      setError("The hint could not be created. Check your connection and try again.");
    } finally {
      setPending(null);
    }
  }

  async function stronger() {
    if (!report) return;
    setError(null);
    setPending("stronger");
    try {
      const response = await fetch("/api/hint", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reportId: report.id }),
      });
      const payload = (await response.json()) as HintPayload;
      if (!response.ok) {
        setError(payload.error ?? "A stronger hint is not available right now.");
        return;
      }
      setReport(payload.report);
      setMock(payload.mock);
      router.refresh();
    } catch {
      setError("A stronger hint is not available right now.");
    } finally {
      setPending(null);
    }
  }

  async function fixed() {
    if (!report) return;
    setError(null);
    setPending("fixed");
    try {
      const response = await fetch(`/api/reports/${report.id}/resolve`, { method: "POST" });
      const payload = (await response.json()) as HintPayload;
      if (!response.ok) {
        setError(payload.error ?? "That could not be saved.");
        return;
      }
      setReport(payload.report);
      setFixedMessage("Saved. Your instructor can see that this one is fixed, and which hint you needed.");
      router.refresh();
    } catch {
      setError("That could not be saved.");
    } finally {
      setPending(null);
    }
  }

  const latest = report?.hints.at(-1);
  const history = recentReports(initialReports);
  const historyNote = hiddenReportsNote(history.hiddenCount);

  return (
    <div className="grid gap-8">
      <section className="surface-card rounded-3xl p-5 sm:p-7" aria-labelledby="paste-heading">
        <p className="text-sm font-semibold uppercase tracking-wide text-teal-dark">Learner desk</p>
        <h1 id="paste-heading" className="mt-2 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
          Paste the error. Get a hint, not the answer.
        </h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-muted">
          Lab output stays on the server. Secrets such as keys, passwords, tokens, and email addresses are removed before a hint is written.
        </p>
        <div className="mt-6 grid gap-2">
          <label className="font-semibold" htmlFor="topic">
            Lab topic <span className="font-normal text-muted">(optional)</span>
          </label>
          <select
            id="topic"
            className="field-control min-h-12 rounded-2xl px-3"
            value={topic}
            onChange={(event) => setTopic(event.target.value as Topic | "")}
          >
            <option value="">Not sure</option>
            <option value="aws">AWS</option>
            <option value="linux">Linux</option>
            <option value="docker">Docker</option>
          </select>
        </div>
        <div className="mt-4 grid gap-2">
          <label className="font-semibold" htmlFor="error-text">
            Error message or terminal output
          </label>
          <textarea
            id="error-text"
            className="field-control min-h-44 rounded-2xl px-3 py-3 font-mono text-sm leading-relaxed"
            value={text}
            maxLength={MAX_INPUT_CHARS}
            onChange={(event) => setText(event.target.value)}
            placeholder="Paste the lines from the lab, starting with the error."
            spellCheck={false}
          />
          <p className="text-sm text-muted" aria-live="polite">
            {text.length.toLocaleString("en-US")} / {MAX_INPUT_CHARS.toLocaleString("en-US")} characters
          </p>
        </div>
        <div className="mt-4">
          <p className="text-sm font-semibold text-muted">Try a sample error</p>
          <div className="mt-2 flex flex-wrap gap-2" aria-label="Sample errors">
            {SAMPLE_ERRORS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="chip rounded-full px-3 py-2 text-sm font-semibold"
                onClick={() => {
                  setText(sample.text);
                  setTopic(sample.topic);
                  setReport(null);
                  setFixedMessage(null);
                  setError(null);
                }}
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="btn-accent mt-5 px-6 py-3"
          onClick={explain}
          disabled={pending !== null || text.trim().length === 0}
        >
          {pending === "explain" ? "Reading the error…" : "Explain this error"}
        </button>
        {error ? (
          <p className="mt-4 rounded-2xl border border-sample-line bg-sample px-4 py-3 font-semibold" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {report && latest ? (
        <section className="surface-card rounded-3xl border-teal/30 p-5 sm:p-7" aria-live="polite" aria-labelledby="hint-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold uppercase tracking-wide text-teal-dark">Hint {latest.level} of 3</p>
            <ol className="flex items-center gap-2" aria-label="Hint progress">
              {HINT_STEPS.map((step) => {
                const reached = step <= latest.level;
                const current = step === latest.level;
                return (
                  <li key={step}>
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${
                        current
                          ? "bg-teal text-on-accent"
                          : reached
                            ? "bg-hint text-teal-dark"
                            : "border border-line text-muted"
                      }`}
                      aria-current={current ? "step" : undefined}
                    >
                      {step}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <h2 id="hint-heading" className="mt-3 font-serif text-2xl font-semibold">
            {report.category}
          </h2>
          <div className="mt-4 rounded-2xl border border-line bg-hint px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">What this means</p>
            <p className="wrap-anywhere mt-1 text-lg leading-relaxed">{formatCoachText(report.explanation)}</p>
          </div>
          <ol className="mt-4 grid gap-3">
            {report.hints.map((hint) => (
              <li key={hint.level} className="flex gap-3 rounded-2xl border border-line bg-paper px-4 py-3">
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal text-xs font-semibold text-on-accent">
                  {hint.level}
                </span>
                <p className="wrap-anywhere leading-relaxed">
                  <span className="font-semibold">Hint {hint.level}. </span>
                  {formatCoachText(hint.hintText)}
                </p>
              </li>
            ))}
          </ol>
          <div className="mt-4 grid gap-2">
            {mock ? (
              <p className="rounded-2xl bg-hint px-3 py-2 text-sm text-muted">
                Practice hint from the local mock provider. No call was made to Amazon Bedrock.
              </p>
            ) : (
              <p className="rounded-2xl bg-hint px-3 py-2 text-sm text-muted">
                Hint written by Amazon Bedrock. The model id comes from the environment, not from the repo.
              </p>
            )}
            {redacted.length > 0 ? (
              <p className="rounded-2xl border border-line px-3 py-2 text-sm text-muted">
                Removed before the hint was written: {redacted.join(", ")}.
              </p>
            ) : (
              <p className="rounded-2xl border border-line px-3 py-2 text-sm text-muted">
                Secrets are scrubbed on the server before a hint is written. None were found in this paste.
              </p>
            )}
          </div>
          {fixedMessage ? (
            <p className="mt-4 rounded-2xl bg-good-bg px-4 py-3 font-semibold text-good" role="status">
              {fixedMessage}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-ghost px-5 py-3"
              onClick={stronger}
              disabled={pending !== null || report.resolved || report.hintLevelReached >= 3}
            >
              {pending === "stronger" ? "Thinking…" : "Give me a stronger hint"}
            </button>
            <button
              type="button"
              className="btn-primary px-5 py-3"
              onClick={fixed}
              disabled={pending !== null || report.resolved}
            >
              {report.resolved ? "Marked fixed" : pending === "fixed" ? "Saving…" : "I fixed it!"}
            </button>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className="font-serif text-2xl font-semibold">
          Your reports
        </h2>
        {initialReports.length === 0 ? (
          <p className="surface-card mt-3 rounded-2xl px-4 py-5 text-muted">None yet. Paste an error above.</p>
        ) : (
          <>
            {historyNote ? <p className="mt-2 text-sm text-muted">{historyNote}</p> : null}
            <ul className="mt-3 grid gap-3">
              {history.shown.map((item) => (
                <li key={item.id} className="surface-card min-w-0 rounded-2xl px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{item.category}</span>
                      {item.isSample ? <span className="pill bg-sample text-ink">Sample data</span> : null}
                      <span className="pill bg-hint text-muted">
                        Hint {item.hintLevelReached}
                        {item.resolved ? " · fixed" : " · open"}
                      </span>
                    </div>
                    <RemoveReportButton
                      reportId={item.id}
                      onRemoved={(reportId) => {
                        if (report?.id === reportId) {
                          setReport(null);
                          setFixedMessage(null);
                        }
                      }}
                    />
                  </div>
                  <p className="report-snippet mt-2">{item.rawTextScrubbed}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
