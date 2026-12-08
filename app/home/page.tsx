import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { homeFor } from "@/lib/routes";

export default async function HomeRedirectPage() {
  const user = await getCurrentUser();
  redirect(user ? homeFor(user.role) : "/login");
}
