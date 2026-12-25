import type { Metadata } from "next";
import { DemoButtons } from "@/components/demo-buttons";
import { SiteHeader } from "@/components/site-header";
import { signInErrorMessage } from "@/lib/amplify/sign-in";
import { getRequestContext } from "@/lib/current-user";
import { DEMO_ACCOUNTS } from "@/lib/demo-users";

export const metadata: Metadata = { title: "Sign in" };

const MESSAGES: Record<string, string> = {
  demo: "The demo account could not be opened. Use the email and password below, or run this app locally where the demo accounts are built in.",
  demo_role: "Choose the learner demo or the instructor demo.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { user, mode } = await getRequestContext();
  const params = await searchParams;
  const learner = DEMO_ACCOUNTS.find((account) => account.role === "learner");
  const instructor = DEMO_ACCOUNTS.find((account) => account.role === "instructor");
  const message = params.error ? (MESSAGES[params.error] ?? signInErrorMessage(params.error)) : null;

  return (
    <>
      <SiteHeader user={user} mode={mode} showSignIn={false} />
      <main id="main" className="mx-auto grid max-w-xl gap-6 px-4 py-10 sm:py-14">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-teal-dark">Lab Lifeline</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold">Sign in</h1>
          <p className="mt-2 leading-relaxed text-muted">Use a demo account, or the email and password for this lab.</p>
        </div>
        {message ? (
          <p className="rounded-2xl border border-sample-line bg-sample px-4 py-3 font-semibold" role="alert">
            {message}
          </p>
        ) : null}
        <form className="surface-card grid gap-4 rounded-3xl p-5 sm:p-6" action="/api/auth/login" method="post">
          <div className="grid gap-2">
            <label className="font-semibold" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              className="field-control min-h-12 rounded-2xl px-3"
            />
          </div>
          <div className="grid gap-2">
            <label className="font-semibold" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              minLength={8}
              className="field-control min-h-12 rounded-2xl px-3"
            />
          </div>
          <button className="btn-primary px-5" type="submit">
            Sign in
          </button>
        </form>
        <div className="surface-card rounded-3xl p-5">
          <h2 className="font-semibold">Or open a demo</h2>
          <div className="mt-3">
            <DemoButtons />
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Demo learner: {learner?.email} · {learner?.password}. Demo instructor: {instructor?.email} · {instructor?.password}.
            The first sign-in on a new preview creates these accounts.
          </p>
        </div>
      </main>
    </>
  );
}
