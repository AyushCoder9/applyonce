import { z } from "zod";
import { db, t, eq, and, gt, count } from "@applyonce/db";
import { providers } from "@applyonce/providers";
import { handler, ok, ApiError } from "@/lib/api";
import { getSession } from "@/lib/session";
import { contactAckEmail } from "@/lib/emails";

const Body = z.object({
  name: z.string().trim().min(1).max(120), email: z.email().max(200), topic: z.enum(["support", "sales", "privacy", "other"]),
  message: z.string().trim().min(10, "Tell us a little more").max(5000), website: z.string().max(0).optional().or(z.literal("")),
});

/** POST /api/v1/contact — public support/sales form. Honeypot + 3 messages per email per hour. */
export const POST = handler(async (req) => {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin && origin !== process.env.BETTER_AUTH_URL) throw new ApiError(403, "ORIGIN_NOT_ALLOWED");
  const raw = await req.json().catch(() => ({})) as Record<string, unknown>;
  if (raw.website) return ok({ received: true }); // bot
  const b = Body.parse(raw);
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(t.contactMessages).where(and(eq(t.contactMessages.email, b.email.toLowerCase()), gt(t.contactMessages.createdAt, new Date(Date.now() - 3_600_000))));
  if (n >= 3) throw new ApiError(429, "TOO_MANY", "You've sent a few messages already — we'll get back to you soon.");
  const s = await getSession();
  await db.insert(t.contactMessages).values({ name: b.name, email: b.email.toLowerCase(), topic: b.topic, message: b.message, userId: s?.user.id ?? null, meta: { ua: req.headers.get("user-agent")?.slice(0, 200) } });
  const support = process.env.SUPPORT_EMAIL;
  await Promise.allSettled([
    providers.email.send(b.email, "We got your message — ApplyOnce", contactAckEmail(b.name)),
    support ? providers.email.send(support, `[${b.topic}] ${b.name}`, `<p>From ${b.name} &lt;${b.email}&gt;</p><pre style="white-space:pre-wrap">${b.message.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</pre>`) : Promise.resolve(),
  ]);
  return ok({ received: true });
});
