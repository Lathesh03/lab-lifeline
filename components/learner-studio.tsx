"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SAMPLE_ERRORS } from "@/lib/sample-errors";
import { MAX_INPUT_CHARS } from "@/lib/scrub";
import type { ErrorReport, Topic } from "@/lib/types";

type HintPayload = {
  report: ErrorReport;
  mock: boolean;
  redacted: string[];
  error?: string;
};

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

  return (
    <div className="grid gap-8">
      <section className="rounded-3xl border border-line bg-card p-5 shadow-sm sm:p-7" aria-labelledby="paste-heading">
        <h1 id="paste-heading" className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
          Paste the error. Get a hint, not the answer.
        </h1>
        <p className="mt-2 max-w-2xl text-muted">
          Lab output stays on the server. Secrets such as keys, passwords, tokens, and email addresses are removed before a hint is written.
        </p>
        <div className="mt-5 grid gap-2">
          <label className="font-semibold" htmlFor="topic">
            Lab topic <span className="font-normal text-muted">(optional)</span>
          </label>
          <select
            id="topic"
            className="min-h-12 rounded-2xl border border-line bg-white px-3"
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
            className="min-h-44 rounded-2xl border border-line bg-white px-3 py-3 leading-relaxed"
            value={text}
            maxLength={MAX_INPUT_CHARS}
            onChange={(event) => setText(event.target.value)}
            placeholder="Paste the lines from the lab, starting with the error."
          />
          <p className="text-sm text-muted" aria-live="polite">
            {text.length.toLocaleString("en-US")} / {MAX_INPUT_CHARS.toLocaleString("en-US")} characters
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Sample errors">
          {SAMPLE_ERRORS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="rounded-full border border-line bg-paper px-3 py-2 text-sm font-semibold"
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
        <button
          type="button"
          className="mt-5 min-h-12 rounded-full bg-clay px-6 py-3 font-semibold text-white disabled:opacity-60"
          onClick={explain}
          disabled={pending !== null || text.trim().length === 0}
        >
          {pending === "explain" ? "Reading the error…" : "Explain this error"}
        </button>
        {error ? (
          <p className="mt-4 rounded-2xl bg-sample px-4 py-3 font-semibold" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {report && latest ? (
        <section className="rounded-3xl border border-teal/30 bg-card p-5 sm:p-7" aria-live="polite" aria-labelledby="hint-heading">
          <p className="text-sm font-semibold uppercase tracking-wide text-teal-dark">Hint {latest.level} of 3</p>
          <h2 id="hint-heading" className="mt-1 font-serif text-2xl font-semibold">
            {report.category}
          </h2>
          <p className="mt-3 text-lg leading-relaxed">{report.explanation}</p>
          <ol className="mt-4 grid gap-3">
            {report.hints.map((hint) => (
              <li key={hint.level} className="rounded-2xl bg-paper px-4 py-3">
                <span className="font-semibold">Hint {hint.level}. </span>
                {hint.hintText}
              </li>
            ))}
          </ol>
          {mock ? (
            <p className="mt-4 text-sm text-muted">
              Practice hint from the local mock provider. No call was made to Amazon Bedrock.
            </p>
          ) : (
            <p className="mt-4 text-sm text-muted">Hint written by Amazon Bedrock. The model id comes from the environment, not from the repo.</p>
          )}
          {redacted.length > 0 ? (
            <p className="mt-2 text-sm text-muted">Removed before the hint was written: {redacted.join(", ")}.</p>
          ) : null}
          {fixedMessage ? (
            <p className="mt-4 rounded-2xl bg-[#e5f4ea] px-4 py-3 font-semibold text-good" role="status">
              {fixedMessage}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className="min-h-12 rounded-full border border-ink px-5 py-3 font-semibold disabled:opacity-50"
              onClick={stronger}
              disabled={pending !== null || report.resolved || report.hintLevelReached >= 3}
            >
              {pending === "stronger" ? "Thinking…" : "Give me a stronger hint"}
            </button>
            <button
              type="button"
              className="min-h-12 rounded-full bg-teal px-5 py-3 font-semibold text-white disabled:opacity-50"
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
          <p className="mt-2 text-muted">None yet. Paste an error above.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {initialReports.map((item) => (
              <li key={item.id} className="rounded-2xl border border-line bg-card px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{item.category}</span>
                  {item.isSample ? (
                    <span className="rounded-full bg-sample px-2 py-0.5 text-xs font-semibold">Sample data</span>
                  ) : null}
                  <span className="text-sm text-muted">
                    Hint {item.hintLevelReached}
                    {item.resolved ? " · fixed" : " · open"}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-muted">{item.rawTextScrubbed}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
