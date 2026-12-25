import { amplifyConfigured } from "@/lib/config";
import { authenticateDemo, DEMO_ACCOUNTS } from "@/lib/demo-users";

export type ServerSignIn =
  | {
      cookie: {
        name: string;
        value: string;
        options: {
          httpOnly: true;
          secure: boolean;
          sameSite: "lax";
          path: "/";
          maxAge?: number;
        };
      };
    }
  | { error: string };

type FetchLike = typeof fetch;

/**
 * Signs a user in against the Amplify Gen 3 backend and returns the session
 * cookie to set on the app response. Follows the skill reference
 * backend-sdk-server.md: take the cookie name from the answer, and decode
 * the value before Next.js encodes it again.
 *
 * A preview backend starts empty. The two documented demo passwords create
 * those accounts on first use, then sign in. Any other password is unchanged.
 */
export async function signInOnServer(
  email: string,
  password: string,
  fetchImpl: FetchLike = fetch,
): Promise<ServerSignIn> {
  const signedIn = await postAuth("/auth/sign-in/email", { email, password }, fetchImpl);
  if (!("error" in signedIn) || signedIn.error !== "INVALID_EMAIL_OR_PASSWORD") return signedIn;
  if (!authenticateDemo(email, password)) return signedIn;
  const account = DEMO_ACCOUNTS.find((item) => item.email === email.trim().toLowerCase());
  if (!account) return signedIn;
  const created = await postAuth(
    "/auth/sign-up/email",
    { email: account.email, password: account.password, name: account.displayName },
    fetchImpl,
  );
  if (!("error" in created)) return created;
  return signedIn;
}

async function postAuth(
  path: string,
  body: Record<string, string>,
  fetchImpl: FetchLike,
): Promise<ServerSignIn> {
  if (!amplifyConfigured()) {
    return { error: "BACKEND_NOT_CONFIGURED" };
  }
  const backendUrl = process.env.AMPLIFY_BACKEND_URL!;
  const answer = await fetchImpl(`${backendUrl}${path}`, {
    method: "POST",
    headers: {
      apikey: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!,
      "content-type": "application/json",
      origin: new URL(backendUrl).origin,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!answer.ok) {
    const payload = (await answer.json().catch(() => ({}))) as { code?: string };
    return { error: payload.code ?? "SIGN_IN_FAILED" };
  }
  return readSessionCookie(answer);
}

function readSessionCookie(answer: Response): ServerSignIn {
  for (const line of answer.headers.getSetCookie()) {
    const [pair, ...attributes] = line.split(";");
    if (!pair) continue;
    const name = pair.slice(0, pair.indexOf("=")).trim();
    const value = pair.slice(pair.indexOf("=") + 1);
    if (!name.endsWith("amplifygen3.session_token") || !value) continue;
    const maxAge = attributes.find((item) => item.trim().toLowerCase().startsWith("max-age="))?.split("=")[1];
    return {
      cookie: {
        name,
        value: decodeURIComponent(value),
        options: {
          httpOnly: true,
          secure: name.startsWith("__"),
          sameSite: "lax",
          path: "/",
          maxAge: Number(maxAge) || undefined,
        },
      },
    };
  }
  return { error: "NO_SESSION_COOKIE" };
}

export function signInErrorMessage(code: string): string {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD":
    case "credentials":
      return "That email or password is not right.";
    case "INVALID_ORIGIN":
      return "This site is not on the backend trusted origins list. Add it in amplify.jsonc and deploy again.";
    case "EMAIL_PASSWORD_DISABLED":
      return "Password sign-in is turned off on the backend.";
    case "EMAIL_PASSWORD_SIGN_UP_DISABLED":
      return "This preview has no demo account yet, and sign-up is turned off. Create the demo users with the README commands.";
    case "BACKEND_NOT_CONFIGURED":
      return "The Amplify backend is not configured in this environment.";
    default:
      return "Sign-in did not complete. Check the email and password and try again.";
  }
}
