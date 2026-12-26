import { z } from "zod";
import { db, t, eq } from "@applyonce/db";
import { handler, ok, body, log } from "@/lib/api";
import { adminApi } from "../../_auth";

export const POST = handler(async (req, { params }) => {
  const s = await adminApi();
  const { status } = await body(req, z.object({ status: z.enum(["open", "closed"]) }));
  await db.update(t.contactMessages).set({ status }).where(eq(t.contactMessages.id, params.id!));
  await log(s, `admin.inbox.${status}`, "contact_message", params.id);
  return ok({ status });
});
