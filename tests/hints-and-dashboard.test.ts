import { describe, expect, it } from "vitest";
import { demoUser } from "@/lib/demo-users";
import { AppError } from "@/lib/errors";
import { requestHint } from "@/lib/hint-service";
import { MockHintProvider } from "@/lib/hints/mock";
import { MemoryStore } from "@/lib/memory-store";
import { hiddenReportsNote, recentReports } from "@/lib/reports";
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
    expect(sampleDataNotice([{ isSample: true }, { isSample: false }])).toMatch(/Some reports in the totals/);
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
    expect(await store.deleteReport(learner, hidden!.id)).toBe(false);
    await expect(store.reloadSample(learner)).rejects.toBeInstanceOf(AppError);
  });

  it("lets a learner remove their own report and an instructor remove any report", async () => {
    const store = new MemoryStore();
    const learner = demoUser("learner");
    const instructor = demoUser("instructor");
    const own = (await store.listReports(learner))[0];
    expect(own).toBeTruthy();
    expect(await store.deleteReport(learner, own!.id)).toBe(true);
    expect(await store.getReport(learner, own!.id)).toBeNull();
    const leftover = (await store.listReports(instructor)).find((report) => report.userId !== instructor.id);
    expect(leftover).toBeTruthy();
    expect(await store.deleteReport(instructor, leftover!.id)).toBe(true);
    expect(await store.getReport(instructor, leftover!.id)).toBeNull();
  });

  it("hides older rows from the recent list and keeps the totals", () => {
    const reports = sampleReports();
    const recent = recentReports(reports, 8);
    expect(recent.shown).toHaveLength(8);
    expect(recent.hiddenCount).toBe(4);
    expect(hiddenReportsNote(recent.hiddenCount)).toBe("4 older reports are not listed here.");
    expect(dashboardFromReports(reports).totalReports).toBe(12);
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

  it("does not return a leftover stored secret when a report is read back", async () => {
    const secret = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
    const dirty = sampleReports()[0]!;
    const store = new MemoryStore([
      {
        ...dirty,
        id: "legacy-secret",
        userId: demoUser("learner").id,
        isSample: false,
        rawTextScrubbed: `Error: AccessDenied calling PutObject with key [redacted] and secret ${secret}`,
      },
    ]);
    const listed = await store.listReports(demoUser("learner"));
    expect(listed[0]?.rawTextScrubbed).not.toContain(secret);
    const loaded = await store.getReport(demoUser("learner"), "legacy-secret");
    expect(loaded?.rawTextScrubbed).not.toContain(secret);
  });
});
