import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import type { SessionUser } from "@/lib/types";

export function SiteHeader({
  user,
  mode,
  showSignIn = true,
}: {
  user: SessionUser | null;
  mode: "local" | "amplify";
  showSignIn?: boolean;
}) {
  return (
    <header className="border-b border-line bg-card">
      <div className="mx-auto grid max-w-5xl grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex sm:flex-wrap sm:justify-between sm:py-4">
        <Link href="/" className="font-serif text-2xl font-semibold tracking-tight text-ink">
          Lab Lifeline
        </Link>
        <div className="justify-self-end sm:order-last">
          <ThemeToggle />
        </div>
        <nav className="col-span-2 flex flex-wrap items-center gap-2 text-sm sm:col-span-1 sm:ml-auto" aria-label="Account">
          {mode === "local" ? (
            <span className="pill bg-sample text-ink">Local demo · mock hints</span>
          ) : null}
          {user ? (
            <>
              <span className="hidden px-2 text-muted sm:inline">
                {user.displayName} · {user.role}
              </span>
              <Link className="rounded-full px-3 py-2 font-semibold hover:bg-hint" href="/learner">
                Learner
              </Link>
              {user.role === "instructor" ? (
                <Link className="rounded-full px-3 py-2 font-semibold hover:bg-hint" href="/instructor">
                  Dashboard
                </Link>
              ) : null}
              <form action="/api/auth/logout" method="post">
                <button className="btn-ghost px-3 py-2 text-sm" type="submit">
                  Sign out
                </button>
              </form>
            </>
          ) : showSignIn ? (
            <Link className="btn-primary px-4 py-2 text-sm" href="/login">
              Sign in
            </Link>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
