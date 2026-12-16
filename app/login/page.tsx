import type { Metadata } from "next";
import { DemoButtons } from "@/components/demo-buttons";
import { SiteHeader } from "@/components/site-header";
import { getRequestContext } from "@/lib/current-user";

export const metadata: Metadata = { title: "Sign in" };

const MESSAGES: Record<string, string> = {
  credentials: "That email or password is not right.",
  demo: "The demo account is not on the backend yet. Create it with the commands in the README, or run this app locally where the demo accounts are built in.",
  demo_role: "Choose the learner demo or the instructor demo.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { user, mode } = await getRequestContext();
  const params = await searchParams;
  const message = params.error ? MESSAGES[params.error] : null;

  return (
    <>
      <SiteHeader user={user} mode={mode} />
      <main id="main" className="mx-auto grid max-w-xl gap-6 px-4 py-10">
        <h1 className="font-serif text-4xl font-semibold">Sign in</h1>
        <p className="text-muted">Use a demo account, or the email and password for this lab.</p>
        {message ? (
          <p className="rounded-2xl bg-sample px-4 py-3 font-semibold" role="alert">
            {message}
          </p>
        ) : null}
        <form className="grid gap-4 rounded-3xl border border-line bg-card p-5" action="/api/auth/login" method="post">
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
              className="min-h-12 rounded-2xl border border-line px-3"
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
              className="min-h-12 rounded-2xl border border-line px-3"
            />
          </div>
          <button className="min-h-12 rounded-full bg-teal font-semibold text-white" type="submit">
            Sign in
          </button>
        </form>
        <div>
          <h2 className="font-semibold">Or open a demo</h2>
          <div className="mt-3">
            <DemoButtons />
          </div>
        </div>
      </main>
    </>
  );
}
