import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardView } from "@/components/dashboard-view";
import { SiteHeader } from "@/components/site-header";
import { getRequestContext } from "@/lib/current-user";
import { dashboardFromReports } from "@/lib/stats";

export const metadata: Metadata = { title: "Instructor" };

export default async function InstructorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sample?: string }>;
}) {
  const { user, mode, store } = await getRequestContext();
  if (!user) redirect("/login");
  const params = await searchParams;

  return (
    <>
      <SiteHeader user={user} mode={mode} />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8">
        {user.role !== "instructor" ? (
          <section className="max-w-xl">
            <h1 className="font-serif text-4xl font-semibold">Instructor dashboard</h1>
            <p className="mt-3 text-muted">
              This view is for instructor accounts. Your learner reports stay private to you.
            </p>
            <Link className="mt-5 inline-flex min-h-11 items-center rounded-full bg-teal px-5 font-semibold text-white" href="/learner">
              Back to your hints
            </Link>
          </section>
        ) : (
          <InstructorBody
            store={store}
            user={user}
            notice={
              params.sample === "reloaded"
                ? "Sample data reloaded."
                : params.error === "forbidden"
                  ? "Only an instructor can reload sample data."
                  : params.error
                    ? "Sample data could not be reloaded. If this is a deployed backend, promote the instructor in profiles first."
                    : null
            }
          />
        )}
      </main>
    </>
  );
}

async function InstructorBody({
  store,
  user,
  notice,
}: {
  store: Awaited<ReturnType<typeof getRequestContext>>["store"];
  user: NonNullable<Awaited<ReturnType<typeof getRequestContext>>["user"]>;
  notice: string | null;
}) {
  const reports = await store.listReports(user);
  return <DashboardView stats={dashboardFromReports(reports)} reports={reports} notice={notice} />;
}
