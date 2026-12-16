import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { signInOnServer } from "@/lib/amplify/sign-in";

const COOKIE =
  "__Host-amplifygen3.session_token=session%2Etoken; Max-Age=604800; Path=/; HttpOnly; Secure";

function jsonResponse(status: number, body: unknown, cookies: string[] = []): Response {
  const headers = new Headers({ "content-type": "application/json" });
  for (const line of cookies) headers.append("set-cookie", line);
  return new Response(JSON.stringify(body), { status, headers });
}

describe("demo sign-in on an empty preview", () => {
  const previous = {
    url: process.env.AMPLIFY_BACKEND_URL,
    key: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  };

  afterEach(() => {
    process.env.AMPLIFY_BACKEND_URL = previous.url;
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = previous.key;
  });

  it("creates a missing demo account and keeps any other password as a failure", async () => {
    process.env.AMPLIFY_BACKEND_URL = "https://preview.backend.amplify.app";
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_test";
    const calls: string[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push(url);
      const body = JSON.parse(String(init?.body)) as { email?: string };
      if (url.endsWith("/auth/sign-in/email")) {
        return jsonResponse(401, { code: "INVALID_EMAIL_OR_PASSWORD" });
      }
      expect(body.email).toBe("learner@example.com");
      return jsonResponse(200, { ok: true }, [COOKIE]);
    };

    const created = await signInOnServer("learner@example.com", "LearnLab-demo-1", fetchImpl);
    expect(calls.map((url) => url.split("/auth/")[1])).toEqual(["sign-in/email", "sign-up/email"]);
    expect(created).toMatchObject({
      cookie: { name: "__Host-amplifygen3.session_token", value: "session.token", options: { secure: true } },
    });

    calls.length = 0;
    const stranger = await signInOnServer("someone@example.com", "LearnLab-demo-1", fetchImpl);
    expect(calls).toHaveLength(1);
    expect(stranger).toEqual({ error: "INVALID_EMAIL_OR_PASSWORD" });

    const wrong = await signInOnServer("learner@example.com", "not-the-demo-password", fetchImpl);
    expect(wrong).toEqual({ error: "INVALID_EMAIL_OR_PASSWORD" });
    expect(calls.filter((url) => url.endsWith("/auth/sign-up/email"))).toHaveLength(0);
  });

  it("does not sign up when the demo password already works", async () => {
    process.env.AMPLIFY_BACKEND_URL = "https://preview.backend.amplify.app";
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_test";
    const calls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      calls.push(String(input));
      return jsonResponse(200, { ok: true }, [COOKIE]);
    };
    const result = await signInOnServer("instructor@example.com", "TeachLab-demo-1", fetchImpl);
    expect(calls).toHaveLength(1);
    expect(result).toMatchObject({ cookie: { value: "session.token" } });
  });

  it("lets only the documented instructor email insert an instructor profile", () => {
    const sql = readFileSync("migrations/20261216200000_allow_demo_instructor_profile.sql", "utf8");
    expect(sql).toContain("lower((select auth.email())) = 'instructor@example.com'");
    expect(sql).toContain("role = 'instructor'");
    expect(sql).not.toMatch(/security definer/i);
    expect(sql).not.toMatch(/using\s*\(\s*true\s*\)/i);
  });
});
