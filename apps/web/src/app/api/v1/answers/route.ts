import { z } from "zod";
import { db, t, eq, desc } from "@applyonce/db";
import { handler, citizen, ok, body } from "@/lib/api";
import { saveAnswers } from "@/lib/answers";

/** GET — saved answers for the active profile. POST {question, answer} — add or replace one. */
export const GET = handler(async (req) => {
  const { profile } = await citizen(req);
  return ok(await db.select().from(t.savedAnswers).where(eq(t.savedAnswers.profileId, profile.id)).orderBy(desc(t.savedAnswers.updatedAt)));
});
export const POST = handler(async (req) => {
  const { profile } = await citizen(req);
  const b = await body(req, z.object({ question: z.string().trim().min(3).max(500), answer: z.string().trim().min(1).max(5000) }));
  await saveAnswers(profile.id, [b], "user");
  return ok({ saved: true });
});
