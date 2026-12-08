import { amplifyConfigured } from "@/lib/config";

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

/**
 * Signs a user in against the Amplify Gen 3 backend and returns the session
 * cookie to set on the app response. Follows the skill reference
 * backend-sdk-server.md: take the cookie name from the answer, and decode
 * the value before Next.js encodes it again.
 */
export async function signInOnServer(email: string, password: string): Promise<ServerSignIn> {
  if (!amplifyConfigured()) {
    return { error: "BACKEND_NOT_CONFIGURED" };
  }
  const backendUrl = process.env.AMPLIFY_BACKEND_URL!;
  const answer = await fetch(`${backendUrl}/auth/sign-in/email`, {
    method: "POST",
    headers: {
      apikey: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!,
      "content-type": "application/json",
      origin: new URL(backendUrl).origin,
    },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  });
  if (!answer.ok) {
    const payload = (await answer.json().catch(() => ({}))) as { code?: string };
    return { error: payload.code ?? "SIGN_IN_FAILED" };
  }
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
      return "That email or password is not right.";
    case "INVALID_ORIGIN":
      return "This site is not on the backend trusted origins list. Add it in amplify.jsonc and deploy again.";
    case "EMAIL_PASSWORD_DISABLED":
      return "Password sign-in is turned off on the backend.";
    case "BACKEND_NOT_CONFIGURED":
      return "The Amplify backend is not configured in this environment.";
    default:
      return "Sign-in did not complete. Check the email and password and try again.";
  }
}
