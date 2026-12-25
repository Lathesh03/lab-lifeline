import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LearnerStudio } from "@/components/learner-studio";
import { SiteHeader } from "@/components/site-header";
import { getRequestContext } from "@/lib/current-user";

export const metadata: Metadata = { title: "Learner" };

export default async function LearnerPage() {
  const { user, mode, store } = await getRequestContext();
  if (!user) redirect("/login");
  const reports = await store.listReports(user);

  return (
    <>
      <SiteHeader user={user} mode={mode} />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        {user.role === "instructor" ? (
          <p className="surface-card mb-4 rounded-2xl px-4 py-3 text-sm">
            You are signed in as an instructor. This is the learner view. The class dashboard is on the Dashboard link.
          </p>
        ) : null}
        <LearnerStudio initialReports={reports.filter((report) => report.userId === user.id)} />
      </main>
    </>
  );
}
