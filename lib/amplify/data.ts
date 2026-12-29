import { createClient, type BackendClient } from "@aws-amplifygen3/backend-client-js";
import { DEMO_ACCOUNTS } from "@/lib/demo-users";
import { AppError } from "@/lib/errors";
import type { NewReportInput, StrongerHintInput } from "@/lib/memory-store";
import { sampleInserts } from "@/lib/sample-seed";
import { scrubStoredReport } from "@/lib/scrub";
import { isHintLevel, isTopic, type ErrorReport, type HintLevel, type HintStep, type SessionUser } from "@/lib/types";

type ReportRow = {
  id: number | string;
  user_id: string;
  learner_label: string;
  raw_text_scrubbed: string;
  topic: string | null;
  category: string;
  explanation: string;
  hint_level_reached: number;
  resolved: boolean;
  is_sample: boolean;
  created_at: string;
  resolved_at: string | null;
};

type HintRow = {
  id?: number | string;
  report_id: number | string;
  level: number;
  hint_text: string;
  created_at: string;
};

type ProfileRow = {
  user_id: string;
  display_name: string;
  role: string;
};

/**
 * Data access as the signed-in user, so row level security applies.
 * The JWT comes from createServerAuth. Never use a service-role client here.
 */
export class AmplifyStore {
  constructor(
    private readonly client: BackendClient,
    private readonly user: SessionUser,
  ) {}

  static fromToken(token: string, user: SessionUser): AmplifyStore {
    const url = process.env.AMPLIFY_BACKEND_URL;
    const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
    if (!url || !key) {
      throw new AppError("The Amplify backend is not configured.", 503, "backend");
    }
    const client = createClient(url, key, { webTokenProvider: () => token });
    return new AmplifyStore(client, user);
  }

  listReports(user: SessionUser): Promise<ErrorReport[]> {
    return this.loadReports(user);
  }

  async getReport(user: SessionUser, id: string): Promise<ErrorReport | null> {
    const reports = await this.loadReports(user);
    return reports.find((report) => report.id === id) ?? null;
  }

  async hintRequestTimes(userId: string): Promise<string[]> {
    const reports = await this.loadReports(this.user);
    return reports
      .filter((report) => report.userId === userId)
      .flatMap((report) => report.hints.map((hint) => hint.createdAt));
  }

  async createReport(input: NewReportInput): Promise<ErrorReport> {
    const inserted = await this.write<ReportRow>("error_reports", {
      user_id: input.user.id,
      learner_label: input.user.displayName,
      raw_text_scrubbed: input.rawTextScrubbed,
      topic: input.topic,
      category: input.category,
      explanation: input.explanation,
      hint_level_reached: 1,
      resolved: false,
      is_sample: false,
    });
    await this.write("hint_steps", {
      report_id: inserted.id,
      level: 1,
      hint_text: input.hintText,
    });
    const report = await this.getReport(input.user, String(inserted.id));
    if (!report) {
      throw new AppError("The report was saved but could not be read back.", 503, "database");
    }
    return report;
  }

  async addStrongerHint(input: StrongerHintInput): Promise<ErrorReport | null> {
    const current = await this.getReport(input.user, input.reportId);
    if (!current || current.userId !== input.user.id) return null;
    const next = (current.hintLevelReached + 1) as HintLevel;
    const { error } = await this.client
      .from("error_reports")
      .update({ hint_level_reached: next })
      .eq("id", input.reportId);
    if (error) this.fail(error, "update report");
    await this.write("hint_steps", {
      report_id: input.reportId,
      level: next,
      hint_text: input.hintText,
    });
    return this.getReport(input.user, input.reportId);
  }

  async markResolved(user: SessionUser, id: string, now: Date): Promise<ErrorReport | null> {
    const current = await this.getReport(user, id);
    if (!current || current.userId !== user.id) return null;
    if (!current.resolved) {
      const { error } = await this.client
        .from("error_reports")
        .update({ resolved: true, resolved_at: now.toISOString() })
        .eq("id", id);
      if (error) this.fail(error, "resolve report");
    }
    return this.getReport(user, id);
  }

  async deleteReport(user: SessionUser, id: string): Promise<boolean> {
    const current = await this.getReport(user, id);
    if (!current) return false;
    if (user.role !== "instructor" && current.userId !== user.id) return false;
    const { error } = await this.client.from("error_reports").delete().eq("id", id);
    if (error) this.fail(error, "delete report");
    return true;
  }

  async reloadSample(user: SessionUser): Promise<void> {
    if (user.role !== "instructor") {
      throw new AppError("Only an instructor can reload sample data.", 403, "forbidden");
    }
    const existing = await this.loadReports(user);
    for (const report of existing.filter((item) => item.isSample && item.userId === user.id)) {
      const { error } = await this.client.from("error_reports").delete().eq("id", report.id);
      if (error) this.fail(error, "delete sample");
    }
    for (const sample of sampleInserts()) {
      const inserted = await this.write<ReportRow>("error_reports", {
        user_id: user.id,
        learner_label: sample.learnerLabel,
        raw_text_scrubbed: sample.rawTextScrubbed,
        topic: sample.topic,
        category: sample.category,
        explanation: sample.explanation,
        hint_level_reached: sample.hintLevelReached,
        resolved: sample.resolved,
        is_sample: true,
        created_at: sample.createdAt,
        resolved_at: sample.resolvedAt,
      });
      for (const hint of sample.hints) {
        await this.write("hint_steps", {
          report_id: inserted.id,
          level: hint.level,
          hint_text: hint.hintText,
          created_at: hint.createdAt,
        });
      }
    }
  }

  private async loadReports(user: SessionUser): Promise<ErrorReport[]> {
    const { data, error } = await this.client
      .from("error_reports")
      .select(
        "id, user_id, learner_label, raw_text_scrubbed, topic, category, explanation, hint_level_reached, resolved, is_sample, created_at, resolved_at",
      );
    if (error) this.fail(error, "list reports");
    const rows = (data ?? []) as ReportRow[];
    const visible = rows.filter((row) => user.role === "instructor" || row.user_id === user.id);
    const ids = visible.map((row) => String(row.id));
    const hints = ids.length === 0 ? [] : await this.loadHints(ids);
    return visible
      .map((row) => toReport(row, hints.filter((hint) => String(hint.report_id) === String(row.id))))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  private async loadHints(ids: string[]): Promise<HintRow[]> {
    const { data, error } = await this.client
      .from("hint_steps")
      .select("id, report_id, level, hint_text, created_at")
      .in("report_id", ids);
    if (error) this.fail(error, "list hints");
    return (data ?? []) as HintRow[];
  }

  private async write<T>(table: "error_reports" | "hint_steps", values: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.client.from(table).insert(values).select();
    if (error) this.fail(error, `insert ${table}`);
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      throw new AppError("The database did not return the saved row.", 503, "database");
    }
    return row as T;
  }

  private fail(error: { message?: string; code?: string }, action: string): never {
    console.error(action, error.code, error.message);
    if (error.code === "42501" || error.code === "WRITE_CONFLICT") {
      throw new AppError(
        "The database refused that write. Instructors must be promoted in profiles before they can save sample data.",
        403,
        "forbidden",
      );
    }
    throw new AppError("The database could not complete that request. Try again in a moment.", 503, "database");
  }
}

export async function ensureProfile(
  client: BackendClient,
  user: { id: string; displayName: string; email?: string },
): Promise<{ displayName: string; role: "learner" | "instructor" }> {
  const { data, error } = await client
    .from("profiles")
    .select("user_id, display_name, role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    console.error("read profile", error.code, error.message);
    throw new AppError("Your profile could not be loaded. Try signing in again.", 503, "database");
  }
  const existing = data as ProfileRow | null;
  if (existing) {
    return {
      displayName: existing.display_name || user.displayName,
      role: existing.role === "instructor" ? "instructor" : "learner",
    };
  }
  const instructorEmail = DEMO_ACCOUNTS.find((account) => account.role === "instructor")?.email;
  const role = user.email?.toLowerCase() === instructorEmail ? "instructor" : "learner";
  const { error: insertError } = await client.from("profiles").insert({
    user_id: user.id,
    display_name: user.displayName,
    role,
  });
  if (insertError) {
    console.error("insert profile", insertError.code, insertError.message);
    throw new AppError("Your profile could not be created. Try signing in again.", 503, "database");
  }
  return { displayName: user.displayName, role };
}

function toReport(row: ReportRow, hints: HintRow[]): ErrorReport {
  const level = isHintLevel(row.hint_level_reached) ? row.hint_level_reached : 1;
  const steps: HintStep[] = hints
    .filter((hint) => isHintLevel(hint.level))
    .map((hint) => ({
      level: hint.level as HintLevel,
      hintText: hint.hint_text,
      createdAt: hint.created_at,
    }))
    .sort((a, b) => a.level - b.level);
  return scrubStoredReport({
    id: String(row.id),
    userId: row.user_id,
    learnerLabel: row.learner_label,
    rawTextScrubbed: row.raw_text_scrubbed,
    topic: isTopic(row.topic) ? row.topic : null,
    category: row.category,
    explanation: row.explanation,
    hintLevelReached: level,
    resolved: row.resolved,
    isSample: row.is_sample,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
    hints: steps,
  });
}
