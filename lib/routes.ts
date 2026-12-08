import { NextResponse } from "next/server";
import type { Role, SessionUser } from "@/lib/types";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";

export function homeFor(role: Role): string {
  return role === "instructor" ? "/instructor" : "/learner";
}

export function redirectWithSession(request: Request, user: SessionUser): NextResponse {
  const response = NextResponse.redirect(new URL(homeFor(user.role), request.url), 303);
  response.cookies.set(SESSION_COOKIE, signSession(user), sessionCookieOptions());
  return response;
}

export function loginErrorRedirect(request: Request, code: string): NextResponse {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", code);
  return NextResponse.redirect(url, 303);
}
