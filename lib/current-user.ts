import { cookies } from "next/headers";
import { createServerAuth } from "@aws-amplifygen3/auth-js/server";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { AmplifyStore, ensureProfile } from "@/lib/amplify/data";
import { amplifyConfigured } from "@/lib/config";
import { getMemoryStore, type MemoryStore } from "@/lib/memory-store";
import { readSession, SESSION_COOKIE } from "@/lib/session";
import type { SessionUser } from "@/lib/types";

export type RequestContext = {
  user: SessionUser | null;
  mode: "local" | "amplify";
  store: MemoryStore | AmplifyStore;
};

export async function getRequestContext(): Promise<RequestContext> {
  if (!amplifyConfigured()) {
    const jar = await cookies();
    const session = readSession(jar.get(SESSION_COOKIE)?.value);
    const store = getMemoryStore();
    const user = session ? store.userById(session.id) : null;
    return { user, mode: "local", store };
  }

  const jar = await cookies();
  const auth = createServerAuth({
    baseUrl: `${process.env.AMPLIFY_BACKEND_URL}/auth`,
    publishableKey: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!,
    cookies: jar,
  });
  const { data, error } = await auth.getSession();
  if (error || !data.session?.user) {
    return { user: null, mode: "amplify", store: getMemoryStore() };
  }
  const sessionUser = data.session.user;
  const token = data.session.access_token;
  const client = createClient(process.env.AMPLIFY_BACKEND_URL!, process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!, {
    webTokenProvider: () => token,
  });
  const profile = await ensureProfile(client, {
    id: sessionUser.id,
    email: sessionUser.email ?? "",
    displayName: sessionUser.name?.trim() || sessionUser.email?.split("@")[0] || "Learner",
  });
  const user: SessionUser = {
    id: sessionUser.id,
    email: sessionUser.email ?? "",
    displayName: profile.displayName,
    role: profile.role,
  };
  return { user, mode: "amplify", store: AmplifyStore.fromToken(token, user) };
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const context = await getRequestContext();
  return context.user;
}
