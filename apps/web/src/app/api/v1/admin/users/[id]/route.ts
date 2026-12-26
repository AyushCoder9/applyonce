import { z } from "zod";
import { db, t, eq } from "@applyonce/db";
import { handler, ok, body, log, ApiError } from "@/lib/api";
import { grantPlan } from "@/lib/billing";
import { adminApi } from "../../_auth";

/** POST {action, days?} — suspend/unsuspend, admin role, complimentary Pro. Every action is audited. */
export const POST = handler(async (req, { params }) => {
  const s = await adminApi();
  const { action, days } = await body(req, z.object({ action: z.enum(["suspend", "unsuspend", "make_admin", "remove_admin", "grant_pro", "revoke_pro"]), days: z.number().int().min(1).max(3650).optional() }));
  const id = params.id!;
  const u = await db.query.user.findFirst({ where: eq(t.user.id, id) });
  if (!u) throw new ApiError(404, "USER_NOT_FOUND");
  if (id === s.user.id && (action === "suspend" || action === "remove_admin")) throw new ApiError(400, "SELF_ACTION", "You can't do that to your own account.");
  switch (action) {
    case "suspend":
      await db.update(t.user).set({ suspendedAt: new Date() }).where(eq(t.user.id, id));
      await db.delete(t.session).where(eq(t.session.userId, id)); // signs out every device and extension
      break;
    case "unsuspend": await db.update(t.user).set({ suspendedAt: null }).where(eq(t.user.id, id)); break;
    case "make_admin": await db.update(t.user).set({ role: "admin" }).where(eq(t.user.id, id)); break;
    case "remove_admin": await db.update(t.user).set({ role: "citizen" }).where(eq(t.user.id, id)); break;
    case "grant_pro": await grantPlan(id, "pro", new Date(Date.now() + (days ?? 30) * 86_400_000)); break;
    case "revoke_pro": {
      const sub = await db.query.subscriptions.findFirst({ where: eq(t.subscriptions.userId, id) });
      if (sub?.provider === "stripe" && sub.status !== "canceled") throw new ApiError(409, "PAID_SUBSCRIPTION", "This user pays via Stripe. Cancel it in the Stripe dashboard instead.");
      await grantPlan(id, "free", null); break;
    }
  }
  await log(s, `admin.user.${action}`, "user", id, { days });
  return ok({ id, action });
});
