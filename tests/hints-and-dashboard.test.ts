import { describe, expect, it } from "vitest";
import { demoUser } from "@/lib/demo-users";
import { AppError } from "@/lib/errors";
import { requestHint } from "@/lib/hint-service";
import { MockHintProvider } from "@/lib/hints/mock";
import { MemoryStore } from "@/lib/memory-store";
import { sampleReports } from "@/lib/sample-seed";
import { dashboardFromReports, median, sampleDataNotice } from "@/lib/stats";
import { MAX_INPUT_CHARS } from "@/lib/scrub";

const FORBIDDEN = /chmod\s+777|AdministratorAccess|systemctl start docker|attach-user-policy|AmazonEC2FullAccess/i;

describe("dashboard math", () => {
  it("computes a median", () => {
    expect(median([])).toBeNull();
    expect(median([4, 1, 9])).toBe(4);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it("summarizes the made-up sample reports", () => {
    const stats = dashboardFromReports(sampleReports());
    expect(stats.totalReports).toBe(12);
    expect(stats.resolvedCount).toBe(9);
    expect(stats.resolvedAtHint1Or2Percent).toBe(66.7);
    expect(stats.medianResolveMs).toBe(9 * 60_000);
    expect(stats.includesSampleData).toBe(true);
    expect(stats.categories[0]).toEqual({ category: "IAM permission denied", count: 4 });
    expect(stats.categories.slice(0, 3).map((item) => item.category)).toEqual([
      "IAM permission denied",
      "Docker daemon not running",
      "Linux file permissions",
    ]);
  });

  it("says when every row is sample data, and when only some rows are", () => {
    expect(sampleDataNotice([{ isSample: true }, { isSample: true }])).toMatch(/These reports are made-up/);
    expect(sampleDataNotice([{ isSample: true }, { isSample: false }])).toMatch(/Some rows below/);
    expect(sampleDataNotice([{ isSample: false }])).toBeNull();
  });
});

describe("local store access", () => {
  it("lets a learner read only their rows and an instructor read all", async () => {
    const store = new MemoryStore();
    const learner = demoUser("learner");
    const instructor = demoUser("instructor");
    const own = await store.listReports(learner);
    const all = await store.listReports(instructor);
    expect(own.every((report) => report.userId === learner.id)).toBe(true);
    expect(own.length).toBeGreaterThan(0);
    expect(all.length).toBeGreaterThan(own.length);
    const hidden = all.find((report) => report.userId !== learner.id);
    expect(hidden).toBeTruthy();
    expect(await store.getReport(learner, hidden!.id)).toBeNull();
    expect(await store.markResolved(learner, hidden!.id, new Date())).toBeNull();
    await expect(store.reloadSample(learner)).rejects.toBeInstanceOf(AppError);
  });
});

describe("hint flow", () => {
  const provider = new MockHintProvider();
  const now = new Date("2026-12-08T18:00:00.000Z");

  it("returns a guiding hint and a stronger one without the full fix", async () => {
    const store = new MemoryStore([]);
    const user = demoUser("learner");
    const first = await requestHint({
      user,
      store,
      provider,
      now,
      body: {
        text: "An error occurred (UnauthorizedOperation) when calling the RunInstances operation: You are not authorized to perform this operation.",
        topic: "aws",
      },
    });
    expect(first.provider).toBe("mock");
    expect(first.report.hintLevelReached).toBe(1);
    expect(first.report.explanation.length).toBeGreaterThan(10);
    expect(first.report.hints[0]?.hintText).not.toMatch(FORBIDDEN);

    const second = await requestHint({
      user,
      store,
      provider,
      now,
      body: { reportId: first.report.id },
    });
    expect(second.report.hintLevelReached).toBe(2);
    expect(second.report.hints[1]?.hintText).not.toBe(first.report.hints[0]?.hintText);
    expect(second.report.hints[1]?.hintText).not.toMatch(FORBIDDEN);

    const third = await requestHint({
      user,
      store,
      provider,
      now: new Date(now.getTime() + 1000),
      body: { reportId: first.report.id },
    });
    expect(third.report.hintLevelReached).toBe(3);
    expect(third.report.hints[2]?.hintText).not.toBe(second.report.hints[1]?.hintText);
    expect(third.report.hints[2]?.hintText).not.toBe(first.report.hints[0]?.hintText);
    expect(third.report.hints[2]?.hintText).not.toMatch(FORBIDDEN);
    await expect(
      requestHint({
        user,
        store,
        provider,
        now,
        body: { reportId: first.report.id },
      }),
    ).rejects.toMatchObject({ code: "max-level" });
  });

  it("rejects an empty paste, a huge paste, and the 31st hint", async () => {
    const store = new MemoryStore([]);
    const user = demoUser("learner");
    await expect(requestHint({ user, store, provider, now, body: { text: "   " } })).rejects.toMatchObject({
      code: "empty",
    });
    await expect(
      requestHint({ user, store, provider, now, body: { text: "x".repeat(MAX_INPUT_CHARS + 1) } }),
    ).rejects.toMatchObject({ code: "too-long" });

    for (let index = 0; index < 30; index += 1) {
      await requestHint({
        user,
        store,
        provider,
        now: new Date(now.getTime() + index * 1000),
        body: { text: `bash: ./lab-${index}.sh: Permission denied` },
      });
    }
    await expect(
      requestHint({
        user,
        store,
        provider,
        now,
        body: { text: "bash: ./one-more.sh: Permission denied" },
      }),
    ).rejects.toMatchObject({ code: "rate-limit" });
  });

  it("scrubs secrets before they are stored", async () => {
    const store = new MemoryStore([]);
    const result = await requestHint({
      user: demoUser("learner"),
      store,
      provider,
      now,
      body: {
        text: "AccessDenied for AKIAIOSFODNN7EXAMPLE while calling PutObject. Email ops@example.com password=secret",
        topic: "aws",
      },
    });
    expect(result.redacted.length).toBeGreaterThan(0);
    expect(result.report.rawTextScrubbed).not.toContain("AKIA");
    expect(result.report.rawTextScrubbed).not.toContain("ops@example.com");
    expect(result.report.rawTextScrubbed).not.toContain("secret");
  });
});
