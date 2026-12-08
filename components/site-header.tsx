import Link from "next/link";
import type { SessionUser } from "@/lib/types";

export function SiteHeader({ user, mode }: { user: SessionUser | null; mode: "local" | "amplify" }) {
  return (
    <header className="border-b border-line bg-card/80">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
        <Link href="/" className="font-serif text-2xl font-semibold tracking-tight text-ink">
          Lab Lifeline
        </Link>
        <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label="Account">
          {mode === "local" ? (
            <span className="rounded-full bg-sample px-3 py-1 font-semibold text-ink">Local demo · mock hints</span>
          ) : null}
          {user ? (
            <>
              <span className="px-2 text-muted">
                {user.displayName} · {user.role}
              </span>
              <Link className="rounded-full px-3 py-2 font-semibold hover:bg-paper" href="/learner">
                Learner
              </Link>
              {user.role === "instructor" ? (
                <Link className="rounded-full px-3 py-2 font-semibold hover:bg-paper" href="/instructor">
                  Dashboard
                </Link>
              ) : null}
              <form action="/api/auth/logout" method="post">
                <button className="rounded-full border border-line bg-card px-3 py-2 font-semibold" type="submit">
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <Link className="rounded-full bg-teal px-4 py-2 font-semibold text-white" href="/login">
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
