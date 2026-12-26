import { handler, citizen, ok } from "@/lib/api";
import { planFor, usageFor, stripeConfigured } from "@/lib/billing";
import { PLANS } from "@/lib/plans";

/** GET /api/v1/billing — current plan, subscription state and this month's usage. */
export const GET = handler(async (req) => {
  const { user } = await citizen(req);
  const [{ plan, sub }, used] = await Promise.all([planFor(user.id), usageFor(user.id)]);
  return ok({ plan, limits: PLANS[plan].limits, used, configured: stripeConfigured(),
    subscription: sub && { status: sub.status, interval: sub.interval, provider: sub.provider, currentPeriodEnd: sub.currentPeriodEnd, cancelAtPeriodEnd: sub.cancelAtPeriodEnd } });
});
