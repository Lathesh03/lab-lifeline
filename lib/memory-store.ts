import { randomUUID } from "node:crypto";
import { authenticateDemo, demoUser } from "@/lib/demo-users";
import { AppError } from "@/lib/errors";
import { sampleReports } from "@/lib/sample-seed";
import { scrubStoredReport } from "@/lib/scrub";
import type { ErrorReport, HintLevel, SessionUser, Topic } from "@/lib/types";

export type NewReportInput = {
  user: SessionUser;
  rawTextScrubbed: string;
  topic: Topic | null;
  category: string;
  explanation: string;
  hintText: string;
  now: Date;
};

export type StrongerHintInput = {
  user: SessionUser;
  reportId: string;
  hintText: string;
  now: Date;
};

/**
 * In-process store for local development without the Amplify backend.
 * Sample rows are reloaded with the process. Reports a learner adds stay until restart.
 */
export class MemoryStore {
  private reports: ErrorReport[];

  constructor(reports: ErrorReport[] = sampleReports()) {
    this.reports = reports.map(cloneReport);
  }

  authenticate(email: string, password: string): SessionUser | null {
    return authenticateDemo(email, password);
  }

  userById(id: string): SessionUser | null {
    if (id === "demo-learner") return demoUser("learner");
    if (id === "demo-instructor") return demoUser("instructor");
    return null;
  }

  async listReports(user: SessionUser): Promise<ErrorReport[]> {
    return this.visible(user)
      .slice()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((report) => scrubStoredReport(cloneReport(report)));
  }

  async getReport(user: SessionUser, id: string): Promise<ErrorReport | null> {
    const report = this.reports.find((item) => item.id === id);
    if (!report || !this.canRead(user, report)) return null;
    return scrubStoredReport(cloneReport(report));
  }

  async hintRequestTimes(userId: string): Promise<string[]> {
    return this.reports
      .filter((report) => report.userId === userId)
      .flatMap((report) => report.hints.map((hint) => hint.createdAt));
  }

  async createReport(input: NewReportInput): Promise<ErrorReport> {
    const now = input.now.toISOString();
    const report: ErrorReport = {
      id: randomUUID(),
      userId: input.user.id,
      learnerLabel: input.user.displayName,
      rawTextScrubbed: input.rawTextScrubbed,
      topic: input.topic,
      category: input.category,
      explanation: input.explanation,
      hintLevelReached: 1,
      resolved: false,
      isSample: false,
      createdAt: now,
      resolvedAt: null,
      hints: [{ level: 1, hintText: input.hintText, createdAt: now }],
    };
    this.reports.push(report);
    return scrubStoredReport(cloneReport(report));
  }

  async addStrongerHint(input: StrongerHintInput): Promise<ErrorReport | null> {
    const report = this.reports.find((item) => item.id === input.reportId);
    if (!report || report.userId !== input.user.id) return null;
    const next = (report.hintLevelReached + 1) as HintLevel;
    report.hintLevelReached = next;
    report.hints.push({
      level: next,
      hintText: input.hintText,
      createdAt: input.now.toISOString(),
    });
    return scrubStoredReport(cloneReport(report));
  }

  async markResolved(user: SessionUser, id: string, now: Date): Promise<ErrorReport | null> {
    const report = this.reports.find((item) => item.id === id);
    if (!report || report.userId !== user.id) return null;
    if (!report.resolved) {
      report.resolved = true;
      report.resolvedAt = now.toISOString();
    }
    return scrubStoredReport(cloneReport(report));
  }

  async deleteReport(user: SessionUser, id: string): Promise<boolean> {
    const report = this.reports.find((item) => item.id === id);
    if (!report || !this.canDelete(user, report)) return false;
    this.reports = this.reports.filter((item) => item.id !== id);
    return true;
  }

  async reloadSample(user: SessionUser): Promise<void> {
    if (user.role !== "instructor") {
      throw new AppError("Only an instructor can reload sample data.", 403, "forbidden");
    }
    const kept = this.reports.filter((report) => !report.isSample);
    this.reports = [...sampleReports().map(cloneReport), ...kept];
  }

  private visible(user: SessionUser): ErrorReport[] {
    if (user.role === "instructor") return this.reports;
    return this.reports.filter((report) => report.userId === user.id);
  }

  private canRead(user: SessionUser, report: ErrorReport): boolean {
    return user.role === "instructor" || report.userId === user.id;
  }

  private canDelete(user: SessionUser, report: ErrorReport): boolean {
    return user.role === "instructor" || report.userId === user.id;
  }
}

function cloneReport(report: ErrorReport): ErrorReport {
  return { ...report, hints: report.hints.map((hint) => ({ ...hint })) };
}

const globalStore = globalThis as unknown as { __labLifelineStore?: MemoryStore };

export function getMemoryStore(): MemoryStore {
  if (!globalStore.__labLifelineStore) {
    globalStore.__labLifelineStore = new MemoryStore();
  }
  return globalStore.__labLifelineStore;
}
