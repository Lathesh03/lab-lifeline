import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(request: Request) {
  const jar = await cookies();
  const response = NextResponse.redirect(new URL("/", request.url), 303);
  response.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  for (const cookie of jar.getAll()) {
    if (cookie.name.includes("amplifygen3") || cookie.name.endsWith(".session")) {
      response.cookies.set(cookie.name, "", {
        path: "/",
        maxAge: 0,
        httpOnly: true,
        secure: cookie.name.startsWith("__"),
        sameSite: "lax",
      });
    }
  }
  return response;
}
