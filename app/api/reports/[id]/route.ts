import { getRequestContext } from "@/lib/current-user";
import { AppError, toErrorResponse } from "@/lib/errors";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { user, store } = await getRequestContext();
    if (!user) {
      return Response.json({ error: "Sign in to remove a report.", code: "auth" }, { status: 401 });
    }
    const { id } = await context.params;
    const removed = await store.deleteReport(user, id);
    if (!removed) {
      throw new AppError("That report is not available on this account.", 404, "not-found");
    }
    return Response.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
