import { db, t, eq, audit } from "@applyonce/db";
import { stripe, syncSubscription } from "@/lib/billing";
import { verifyStripeSignature } from "@/lib/stripe-signature";

type Event = { id: string; type: string; data: { object: Record<string, unknown> } };

/**
 * POST /api/v1/billing/webhook — Stripe events. Signature-verified against the raw body,
 * applied once per event id. Configure in Stripe → Developers → Webhooks with events:
 * checkout.session.completed, customer.subscription.created|updated|deleted.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), process.env.STRIPE_WEBHOOK_SECRET ?? "")) {
    return new Response("invalid signature", { status: 400 });
  }
  const event = JSON.parse(raw) as Event;
  const fresh = await db.insert(t.paymentEvents).values({ id: event.id, type: event.type }).onConflictDoNothing().returning({ id: t.paymentEvents.id });
  if (!fresh.length) return Response.json({ received: true, duplicate: true });
  try {
    const o = event.data.object;
    if (event.type === "checkout.session.completed" && o.mode === "subscription" && typeof o.subscription === "string") {
      const sub = await stripe(`subscriptions/${o.subscription}`, undefined, "GET");
      await syncSubscription(sub as never, (o.client_reference_id as string | null) ?? (o.metadata as { userId?: string } | undefined)?.userId);
    } else if (event.type.startsWith("customer.subscription.")) {
      await syncSubscription(o as never);
    }
    await audit({ actorUserId: null, action: `billing.${event.type}`, targetType: "payment_event", targetId: event.id });
  } catch (e) {
    // let Stripe retry: forget the event id so the retry is processed
    await db.delete(t.paymentEvents).where(eq(t.paymentEvents.id, event.id));
    console.error("stripe webhook", event.type, e);
    return new Response("error", { status: 500 });
  }
  return Response.json({ received: true });
}
