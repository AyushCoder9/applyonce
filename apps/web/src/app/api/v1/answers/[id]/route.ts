import { z } from "zod";
import { db, t, eq, and } from "@applyonce/db";
import { handler, citizen, ok, body, ApiError } from "@/lib/api";

const own = async (req: Request, id: string) => {
  const { profile } = await citizen(req);
  const row = await db.query.savedAnswers.findFirst({ where: and(eq(t.savedAnswers.id, id), eq(t.savedAnswers.profileId, profile.id)) });
  if (!row) throw new ApiError(404, "NOT_FOUND");
  return row;
};
/** PATCH {answer} — edit (marks it as yours, so AI never overwrites it). DELETE — remove. */
export const PATCH = handler(async (req, { params }) => {
  const row = await own(req, params.id!);
  const { answer } = await body(req, z.object({ answer: z.string().trim().min(1).max(5000) }));
  await db.update(t.savedAnswers).set({ answer, source: "user" }).where(eq(t.savedAnswers.id, row.id));
  return ok({ id: row.id });
});
export const DELETE = handler(async (req, { params }) => {
  const row = await own(req, params.id!);
  await db.delete(t.savedAnswers).where(eq(t.savedAnswers.id, row.id));
  return ok({ id: row.id });
});
