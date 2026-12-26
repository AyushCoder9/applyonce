import type { Metadata } from "next";
import { db, t, eq, desc } from "@applyonce/db";
import { PageHeader } from "@applyonce/ui";
import { requireUser, requireProfileAccess } from "@/lib/session";
import { AnswersClient } from "@/components/saas/answers-client";

export const metadata: Metadata = { title: "Saved answers" };

export default async function AnswersPage() {
  const s = await requireUser("/app/answers");
  const a = await requireProfileAccess(s);
  const rows = await db.select().from(t.savedAnswers).where(eq(t.savedAnswers.profileId, a.profile.id)).orderBy(desc(t.savedAnswers.updatedAt));
  return (
    <>
      <PageHeader title="Saved answers" subtitle={`Answers to essay and screening questions for ${a.profile.displayName}. The extension reuses them on any portal that asks a similar question — edit once, consistent everywhere.`} />
      <AnswersClient initial={rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }))} />
    </>
  );
}
