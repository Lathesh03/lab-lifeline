import { createHmac, timingSafeEqual } from "node:crypto";
import type { SessionUser } from "@/lib/types";

export const SESSION_COOKIE = "ll_session";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type TokenPayload = SessionUser & { exp: number };

function sessionSecret(): string {
  const fromEnv = process.env.LAB_LIFELINE_SESSION_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  return "local-dev-only-not-for-production";
}

export function signSession(user: SessionUser, now = Date.now()): string {
  const payload: TokenPayload = { ...user, exp: now + WEEK_MS };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function readSession(token: string | undefined, now = Date.now()): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
    if (typeof data.exp !== "number" || data.exp < now) return null;
    if (data.role !== "learner" && data.role !== "instructor") return null;
    if (!data.id || !data.email || !data.displayName) return null;
    return {
      id: data.id,
      email: data.email,
      displayName: data.displayName,
      role: data.role,
    };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(maxAgeSeconds = WEEK_MS / 1000) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
