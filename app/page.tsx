import { DemoButtons } from "@/components/demo-buttons";
import { SiteHeader } from "@/components/site-header";
import { getRequestContext } from "@/lib/current-user";
import { DEMO_ACCOUNTS } from "@/lib/demo-users";

export default async function HomePage() {
  const { user, mode } = await getRequestContext();
  const learner = DEMO_ACCOUNTS.find((account) => account.role === "learner");
  const instructor = DEMO_ACCOUNTS.find((account) => account.role === "instructor");

  return (
    <>
      <SiteHeader user={user} mode={mode} />
      <main id="main" className="mx-auto grid max-w-5xl gap-10 px-4 py-10 sm:py-14">
        <section className="max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-teal-dark">For bootcamp learners</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            When a lab breaks, get a hint that keeps you thinking.
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            Learners paste an AWS, Linux, or Docker error and work through three hints. Instructors see which errors keep coming back, so they can reteach that topic once for the whole group.
          </p>
          <div className="mt-6">
            <DemoButtons />
          </div>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">
            Demo learner: {learner?.email} · {learner?.password}. Demo instructor: {instructor?.email} · {instructor?.password}. These accounts use made-up sample errors. No real learner data.
          </p>
        </section>

        <section className="grid gap-4 sm:grid-cols-3" aria-label="How it works">
          {[
            ["1", "Paste the error", "A big box for the terminal output, plus an optional topic."],
            ["2", "Read the hint", "Plain words first, then a stronger hint if you are still stuck. Never the full answer."],
            ["3", "Mark it fixed", "The dashboard records the hint you needed and how long it took."],
          ].map(([step, title, body]) => (
            <article key={step} className="surface-card rounded-3xl p-5">
              <p className="font-serif text-3xl text-teal-dark">{step}</p>
              <h2 className="mt-2 text-xl font-semibold">{title}</h2>
              <p className="mt-2 leading-relaxed text-muted">{body}</p>
            </article>
          ))}
        </section>
      </main>
    </>
  );
}
