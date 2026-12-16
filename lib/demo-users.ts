import { timingSafeEqual } from "node:crypto";
import type { SessionUser } from "@/lib/types";

/**
 * Public demo accounts for the local mock and for judges.
 * These passwords are documented in the README. They are not cloud credentials.
 */
export const DEMO_ACCOUNTS = [
  {
    id: "demo-learner",
    email: "learner@example.com",
    password: "LearnLab-demo-1",
    displayName: "Demo learner",
    role: "learner",
  },
  {
    id: "demo-instructor",
    email: "instructor@example.com",
    password: "TeachLab-demo-1",
    displayName: "Demo instructor",
    role: "instructor",
  },
] as const;

export type DemoRole = (typeof DEMO_ACCOUNTS)[number]["role"];

export function demoUser(role: DemoRole): SessionUser {
  const account = DEMO_ACCOUNTS.find((item) => item.role === role);
  if (!account) {
    throw new Error("Unknown demo role");
  }
  return {
    id: account.id,
    email: account.email,
    displayName: account.displayName,
    role: account.role,
  };
}

export function authenticateDemo(email: string, password: string): SessionUser | null {
  const account = DEMO_ACCOUNTS.find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
  if (!account || !safeEqual(account.password, password)) return null;
  return {
    id: account.id,
    email: account.email,
    displayName: account.displayName,
    role: account.role,
  };
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
