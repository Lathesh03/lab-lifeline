import { NextResponse } from "next/server";
import { signInErrorMessage, signInOnServer } from "@/lib/amplify/sign-in";
import { amplifyConfigured } from "@/lib/config";
import { DEMO_ACCOUNTS, demoUser, type DemoRole } from "@/lib/demo-users";
import { loginErrorRedirect, redirectWithSession } from "@/lib/routes";

export async function POST(request: Request) {
  const form = await request.formData();
  const role = String(form.get("role") ?? "");
  if (role !== "learner" && role !== "instructor") {
    return loginErrorRedirect(request, "demo");
  }
  const demoRole = role as DemoRole;
  if (!amplifyConfigured()) {
    return redirectWithSession(request, demoUser(demoRole));
  }
  const account = DEMO_ACCOUNTS.find((item) => item.role === demoRole);
  if (!account) return loginErrorRedirect(request, "demo");
  const result = await signInOnServer(account.email, account.password);
  if ("error" in result) {
    console.error("demo sign-in", result.error, signInErrorMessage(result.error));
    return loginErrorRedirect(request, "demo");
  }
  const response = NextResponse.redirect(new URL(demoRole === "instructor" ? "/instructor" : "/learner", request.url), 303);
  response.cookies.set(result.cookie.name, result.cookie.value, result.cookie.options);
  return response;
}
