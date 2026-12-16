import { AppError } from "@/lib/errors";
import type { HintProvider } from "@/lib/hints/types";
import { isOverHintLimit } from "@/lib/rate-limit";
import { MAX_INPUT_CHARS, scrubSecrets } from "@/lib/scrub";
import type { MemoryStore } from "@/lib/memory-store";
import { isHintLevel, isTopic, type ErrorReport, type HintLevel, type SessionUser, type Topic } from "@/lib/types";

type Store = Pick<MemoryStore, "getReport" | "hintRequestTimes" | "createReport" | "addStrongerHint">;

export type HintResponse = {
  report: ErrorReport;
  provider: HintProvider["name"];
  redacted: string[];
  mock: boolean;
};

export async function requestHint(options: {
  user: SessionUser;
  body: unknown;
  store: Store;
  provider: HintProvider;
  now?: Date;
}): Promise<HintResponse> {
  const now = options.now ?? new Date();
  const parsed = parseBody(options.body);
  const times = await options.store.hintRequestTimes(options.user.id);
  if (isOverHintLimit(times, now)) {
    throw new AppError(
      "You have asked for 30 hints in the last hour. Take a short break and try again.",
      429,
      "rate-limit",
    );
  }

  if (parsed.kind === "new") {
    const scrubbed = scrubSecrets(parsed.text);
    const generated = await options.provider.generate({
      scrubbedText: scrubbed.text,
      topic: parsed.topic,
      level: 1,
      priorHints: [],
    });
    const report = await options.store.createReport({
      user: options.user,
      rawTextScrubbed: scrubbed.text,
      topic: parsed.topic,
      category: generated.category,
      explanation: generated.explanation,
      hintText: generated.hint,
      now,
    });
    return {
      report,
      provider: options.provider.name,
      redacted: scrubbed.redacted,
      mock: options.provider.name === "mock",
    };
  }

  const existing = await options.store.getReport(options.user, parsed.reportId);
  if (!existing || existing.userId !== options.user.id) {
    throw new AppError("That report is not available on this account.", 404, "not-found");
  }
  if (existing.resolved) {
    throw new AppError("This report is already marked fixed.", 400, "resolved");
  }
  if (existing.hintLevelReached >= 3) {
    throw new AppError(
      "This is already the strongest hint. It still is not the full answer.",
      400,
      "max-level",
    );
  }
  const nextLevel = (existing.hintLevelReached + 1) as HintLevel;
  if (!isHintLevel(nextLevel)) {
    throw new AppError("This is already the strongest hint.", 400, "max-level");
  }
  const generated = await options.provider.generate({
    scrubbedText: existing.rawTextScrubbed,
    topic: existing.topic,
    level: nextLevel,
    priorHints: existing.hints.map((hint) => hint.hintText),
  });
  const report = await options.store.addStrongerHint({
    user: options.user,
    reportId: existing.id,
    hintText: generated.hint,
    now,
  });
  if (!report) {
    throw new AppError("That report is not available on this account.", 404, "not-found");
  }
  return {
    report,
    provider: options.provider.name,
    redacted: [],
    mock: options.provider.name === "mock",
  };
}

function parseBody(body: unknown): { kind: "new"; text: string; topic: Topic | null } | { kind: "stronger"; reportId: string } {
  if (!body || typeof body !== "object") {
    throw new AppError("Send the lab output as JSON.", 400, "bad-request");
  }
  const record = body as Record<string, unknown>;
  if (typeof record.reportId === "string" && record.reportId.trim()) {
    return { kind: "stronger", reportId: record.reportId.trim() };
  }
  if (typeof record.text !== "string") {
    throw new AppError("Paste the error text first.", 400, "empty");
  }
  const text = record.text.replace(/\r\n/g, "\n");
  if (text.trim().length === 0) {
    throw new AppError("Paste the error text first.", 400, "empty");
  }
  if (text.length > MAX_INPUT_CHARS) {
    throw new AppError(
      `That paste is too long. Keep it under ${MAX_INPUT_CHARS.toLocaleString("en-US")} characters.`,
      400,
      "too-long",
    );
  }
  const topic = record.topic == null || record.topic === "" ? null : record.topic;
  if (topic !== null && !isTopic(topic)) {
    throw new AppError("Choose AWS, Linux, Docker, or leave the topic blank.", 400, "topic");
  }
  return { kind: "new", text, topic };
}
