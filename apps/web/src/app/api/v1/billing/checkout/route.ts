import { z } from "zod";
import { handler, citizen, ok, body, ApiError, log } from "@/lib/api";
import { createCheckout, planFor, stripeConfigured } from "@/lib/billing";

/** POST /api/v1/billing/checkout {interval} → {url} (Stripe-hosted checkout). */
export const POST = handler(async (req) => {
  const { session, user } = await citizen(req);
  const { interval } = await body(req, z.object({ interval: z.enum(["month", "year"]) }));
  if (!stripeConfigured()) throw new ApiError(503, "BILLING_NOT_CONFIGURED", "Payments are not switched on yet. Please try again soon.");
  const { plan, sub } = await planFor(user.id);
  if (plan === "pro" && sub?.provider === "stripe") throw new ApiError(409, "ALREADY_SUBSCRIBED", "You're already on Pro. Use 'Manage billing' to change your plan.");
  const url = await createCheckout(user, interval);
  await log(session, "billing.checkout.start", "user", user.id, { interval });
  return ok({ url });
});
