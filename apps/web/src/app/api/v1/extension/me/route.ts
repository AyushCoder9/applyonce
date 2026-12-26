import { handler, ok } from "@/lib/api";
import { planFor, usageFor } from "@/lib/billing";
import { PLANS } from "@/lib/plans";
import { aiConfigured } from "@/lib/ai";
import { extensionUser } from "../_auth";

/** GET /api/v1/extension/me — plan + this month's usage for the popup. */
export const GET = handler(async (req) => {
  const { user } = await extensionUser(req);
  const [{ plan }, used] = await Promise.all([planFor(user.id), usageFor(user.id)]);
  return ok({ name: user.name, plan, planName: PLANS[plan].name, limits: PLANS[plan].limits, used, ai: aiConfigured() });
});
