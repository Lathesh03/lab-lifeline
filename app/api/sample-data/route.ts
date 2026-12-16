import { NextResponse } from "next/server";
import { getRequestContext } from "@/lib/current-user";
import { AppError } from "@/lib/errors";

export async function POST(request: Request) {
  const { user, store } = await getRequestContext();
  const back = new URL("/instructor", request.url);
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url), 303);
  }
  if (user.role !== "instructor") {
    back.searchParams.set("error", "forbidden");
    return NextResponse.redirect(back, 303);
  }
  try {
    await store.reloadSample(user);
    back.searchParams.set("sample", "reloaded");
  } catch (error) {
    const message = error instanceof AppError ? error.message : "Sample data could not be reloaded.";
    back.searchParams.set("error", message);
  }
  return NextResponse.redirect(back, 303);
}
