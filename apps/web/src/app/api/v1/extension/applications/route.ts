import { z } from "zod";
import { db, t, and, eq, gt, desc } from "@applyonce/db";
import { handler, ok, body } from "@/lib/api";
import { extensionUser } from "../_auth";

const Body = z.object({
  recipe: z.string().min(1).max(60),
  externalRef: z.string().max(80).optional(),
  portalUrl: z.string().url().max(2000).optional(),
  title: z.string().min(1).max(160),
  orgName: z.string().min(1).max(160),
  kind: z.enum(t.appKind.enumValues).optional().default("other"),
  status: z.enum(["draft", "submitted"]).optional().default("submitted"),
});

/**
 * POST /api/v1/extension/applications
 * - after a fill: records a `draft` in the tracker (one per portal page per 14 days),
 * - after a known portal shows a confirmation number: marks it `submitted` with the reference.
 */
export const POST = handler(async (req) => {
  const { profile } = await extensionUser(req);
  const b = await body(req, Body);
  const portalUrl = b.portalUrl ? b.portalUrl.split(/[?#]/)[0]! : null;

  const recent = portalUrl ? await db.query.applications.findFirst({
    where: and(eq(t.applications.profileId, profile.id), eq(t.applications.portalUrl, portalUrl), eq(t.applications.source, "extension"), gt(t.applications.createdAt, new Date(Date.now() - 14 * 86_400_000))),
    orderBy: desc(t.applications.createdAt),
  }) : undefined;

  if (recent) {
    if (b.status === "submitted" && recent.status === "draft") {
      await db.update(t.applications).set({ status: "submitted", submittedAt: new Date(), externalRef: b.externalRef ?? recent.externalRef }).where(eq(t.applications.id, recent.id));
      await db.insert(t.applicationEvents).values({ applicationId: recent.id, type: "status", actor: "citizen", title: "Submitted on the portal", body: b.externalRef ? `Reference ${b.externalRef}` : null });
    }
    return ok({ id: recent.id, deduped: true });
  }

  const [app] = await db.insert(t.applications).values({
    profileId: profile.id, title: b.title, orgName: b.orgName, kind: b.kind,
    externalRef: b.externalRef ?? null, portalUrl,
    status: b.status, submittedAt: b.status === "submitted" ? new Date() : null, source: "extension",
  }).returning({ id: t.applications.id });
  await db.insert(t.applicationEvents).values({
    applicationId: app!.id, type: "created", actor: "citizen",
    title: b.status === "draft" ? "Filled with ApplyOnce — finish and submit on the portal" : `Submitted via ${b.recipe === "generic" ? "browser autofill" : b.recipe}`,
    body: b.externalRef ? `Reference ${b.externalRef}` : null,
  });
  return ok({ id: app!.id });
});
