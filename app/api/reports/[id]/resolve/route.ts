import { getRequestContext } from "@/lib/current-user";
import { AppError, toErrorResponse } from "@/lib/errors";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { user, store } = await getRequestContext();
    if (!user) {
      return Response.json({ error: "Sign in to mark a lab fixed.", code: "auth" }, { status: 401 });
    }
    const { id } = await context.params;
    const report = await store.markResolved(user, id, new Date());
    if (!report) {
      throw new AppError("That report is not available on this account.", 404, "not-found");
    }
    return Response.json({ report });
  } catch (error) {
    return toErrorResponse(error);
  }
}
