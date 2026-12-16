import { NextResponse } from "next/server";
import { signInErrorMessage, signInOnServer } from "@/lib/amplify/sign-in";
import { amplifyConfigured } from "@/lib/config";
import { getMemoryStore } from "@/lib/memory-store";
import { loginErrorRedirect, redirectWithSession } from "@/lib/routes";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  const asForm = !contentType.includes("application/json");
  const { email, password } = await readCredentials(request, asForm);
  if (!email || !password) {
    return fail(request, asForm, 400, "credentials", "Enter both an email and a password.");
  }

  if (!amplifyConfigured()) {
    const user = getMemoryStore().authenticate(email, password);
    if (!user) {
      return fail(request, asForm, 401, "credentials", "That email or password is not right.");
    }
    if (asForm) return redirectWithSession(request, user);
    const response = NextResponse.json({ ok: true, role: user.role });
    response.cookies.set(SESSION_COOKIE, signSession(user), sessionCookieOptions());
    return response;
  }

  const result = await signInOnServer(email, password);
  if ("error" in result) {
    return fail(request, asForm, 401, "credentials", signInErrorMessage(result.error));
  }
  const response = asForm
    ? NextResponse.redirect(new URL("/home", request.url), 303)
    : NextResponse.json({ ok: true });
  response.cookies.set(result.cookie.name, result.cookie.value, result.cookie.options);
  return response;
}

async function readCredentials(request: Request, asForm: boolean) {
  if (!asForm) {
    const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
    return { email: String(body.email ?? "").trim(), password: String(body.password ?? "") };
  }
  const form = await request.formData();
  return { email: String(form.get("email") ?? "").trim(), password: String(form.get("password") ?? "") };
}

function fail(request: Request, asForm: boolean, status: number, code: string, message: string) {
  if (asForm) return loginErrorRedirect(request, code);
  return NextResponse.json({ error: message }, { status });
}
