import { handler, citizen, ok } from "@/lib/api";
import { createPortal } from "@/lib/billing";

/** POST /api/v1/billing/portal → {url} (Stripe customer portal: card, invoices, cancel). */
export const POST = handler(async (req) => {
  const { user } = await citizen(req);
  return ok({ url: await createPortal(user.id) });
});
