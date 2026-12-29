import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HINTS_PER_HOUR, countRecentHints, isOverHintLimit } from "@/lib/rate-limit";
import { MAX_INPUT_CHARS, scrubSecrets, scrubStoredReport } from "@/lib/scrub";
import { readSession, signSession } from "@/lib/session";
import { demoUser } from "@/lib/demo-users";

describe("secret scrubbing", () => {
  it("removes keys, tokens, passwords, and emails and keeps the error", () => {
    const raw = [
      "An error occurred (UnauthorizedOperation) when calling the RunInstances operation.",
      "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE",
      "aws_secret_access_key=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      "password=hunter2",
      "Authorization: Bearer abc.def.ghi",
      "contact learner@example.com",
      "ghp_abcdefghijklmnopqrstuvwxyz0123456789",
    ].join("\n");
    const result = scrubSecrets(raw);
    expect(result.text).toContain("UnauthorizedOperation");
    expect(result.text).not.toContain("AKIA");
    expect(result.text).not.toContain("wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY");
    expect(result.text).not.toContain("hunter2");
    expect(result.text).not.toContain("learner@example.com");
    expect(result.text).not.toContain("ghp_");
    expect(result.text).not.toContain("Bearer abc");
    expect(result.redacted).toEqual(
      expect.arrayContaining(["aws-access-key", "aws-secret", "password", "bearer", "github-token", "email"]),
    );
  });

  it("removes a secret key written after the word secret", () => {
    const secret = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
    const result = scrubSecrets(
      `Error: AccessDenied calling PutObject with key AKIAIOSFODNN7EXAMPLE and secret ${secret}`,
    );
    expect(result.text).toContain("AccessDenied");
    expect(result.text).not.toContain("AKIA");
    expect(result.text).not.toContain(secret);
    expect(result.redacted).toEqual(["aws-access-key", "aws-secret"]);
  });

  it("leaves an ordinary use of the word secret", () => {
    const result = scrubSecrets("The lab says the secret is in the instructions, not in this error.");
    expect(result.text).toContain("secret is in the instructions");
    expect(result.redacted).toEqual([]);
  });

  it("scrubs a leftover stored row that still holds a fake secret", () => {
    const secret = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
    const cleaned = scrubStoredReport({
      id: "old-1",
      userId: "demo-learner",
      learnerLabel: "Demo learner",
      rawTextScrubbed: `Error: AccessDenied calling PutObject with key [redacted] and secret ${secret}`,
      topic: "aws",
      category: "S3 access denied",
      explanation: "S3 refused the upload.",
      hintLevelReached: 1,
      resolved: false,
      isSample: false,
      createdAt: "2026-12-25T21:18:00.000Z",
      resolvedAt: null,
      hints: [{ level: 1, hintText: "Look at the identity that signed the call.", createdAt: "2026-12-25T21:18:00.000Z" }],
    });
    expect(cleaned.rawTextScrubbed).toContain("AccessDenied");
    expect(cleaned.rawTextScrubbed).not.toContain(secret);
    expect(cleaned.rawTextScrubbed).toContain("[redacted]");
  });

  it("caps the documented input size", () => {
    expect(MAX_INPUT_CHARS).toBe(6000);
  });
});

describe("hint rate limit", () => {
  it("allows 30 hints in an hour and blocks the next one", () => {
    const now = new Date("2026-12-08T18:00:00.000Z");
    const recent = Array.from({ length: HINTS_PER_HOUR }, (_, index) =>
      new Date(now.getTime() - index * 1000).toISOString(),
    );
    expect(countRecentHints(recent, now)).toBe(30);
    expect(isOverHintLimit(recent, now)).toBe(true);
    const older = recent.slice(1);
    older.push(new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString());
    expect(isOverHintLimit(older, now)).toBe(false);
  });
});

describe("local session cookie", () => {
  it("round-trips a demo user and rejects a tampered token", () => {
    const user = demoUser("learner");
    const token = signSession(user, Date.parse("2026-12-08T18:00:00.000Z"));
    expect(readSession(token, Date.parse("2026-12-08T19:00:00.000Z"))).toEqual(user);
    expect(readSession(`${token}x`, Date.parse("2026-12-08T19:00:00.000Z"))).toBeNull();
    expect(readSession(token, Date.parse("2026-12-20T19:00:00.000Z"))).toBeNull();
  });
});

describe("migration safety", () => {
  const sql = readFileSync("migrations/20261208200948_create_lab_lifeline_tables.sql", "utf8");

  it("enables RLS, grants access, and scopes policies to the caller", () => {
    for (const table of ["public.profiles", "public.error_reports", "public.hint_steps"]) {
      expect(sql).toContain(`alter table ${table} enable row level security`);
      expect(sql).toContain(`grant `);
    }
    expect(sql).toContain("(select auth.uid())");
    expect(sql).not.toMatch(/using\s*\(\s*true\s*\)/i);
    expect(sql).not.toMatch(/disable row level security/i);
    expect(sql).not.toMatch(/security definer/i);
    expect(sql).toContain('references auth."user"(id)');
    expect(sql).toContain("role = 'instructor'");
  });

  it("lets an instructor delete a leftover report without opening every row", () => {
    const later = readFileSync("migrations/20261229175300_instructor_delete_reports.sql", "utf8");
    expect(later).toContain('create policy "error_reports_delete_instructor"');
    expect(later).toContain("role = 'instructor'");
    expect(later).not.toMatch(/using\s*\(\s*true\s*\)/i);
    expect(later).not.toMatch(/security definer/i);
  });
});
