import { getRequestContext } from "@/lib/current-user";
import { toErrorResponse } from "@/lib/errors";
import { createHintProvider } from "@/lib/hints";
import { requestHint } from "@/lib/hint-service";

export async function POST(request: Request) {
  try {
    const context = await getRequestContext();
    if (!context.user) {
      return Response.json({ error: "Sign in to ask for a hint.", code: "auth" }, { status: 401 });
    }
    const body = await request.json().catch(() => null);
    const result = await requestHint({
      user: context.user,
      body,
      store: context.store,
      provider: createHintProvider(),
    });
    return Response.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
