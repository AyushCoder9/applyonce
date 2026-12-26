import { z } from "zod";
import { handler, ok, body } from "@/lib/api";
import { aiConfigured, mapFields } from "@/lib/ai";
import { consume } from "@/lib/billing";
import { extensionUser } from "../_auth";

const Field = z.object({ ref: z.string().max(40), label: z.string().max(400), type: z.string().max(20), options: z.array(z.string().max(120)).max(60).optional(), context: z.string().max(200).optional() });

/**
 * POST /api/v1/extension/match {fields} → {matches: {ref: factKey}}
 * AI fallback for fields the local matcher could not place. Only labels leave the page —
 * never the user's values. One AI credit per call.
 */
export const POST = handler(async (req) => {
  const { user } = await extensionUser(req);
  const { fields } = await body(req, z.object({ fields: z.array(Field).max(80) }));
  if (!fields.length || !aiConfigured()) return ok({ matches: {}, ai: aiConfigured() });
  await consume(user.id, "ai");
  try { return ok({ matches: await mapFields(fields), ai: true }); }
  catch (e) { console.error("ai.match", e); return ok({ matches: {}, ai: true, degraded: true }); }
});
