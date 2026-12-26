import { z } from "zod";
import { handler, ok, body } from "@/lib/api";
import { aiConfigured, answerQuestions } from "@/lib/ai";
import { consume } from "@/lib/billing";
import { findSavedAnswers, safeFactsForAi, saveAnswers } from "@/lib/answers";
import { extensionUser } from "../_auth";

const Q = z.object({ ref: z.string().max(40), question: z.string().min(2).max(800), type: z.string().max(20), options: z.array(z.string().max(160)).max(60).optional(), maxLength: z.number().int().positive().max(20000).optional() });
const Page = z.object({ title: z.string().max(400).default(""), url: z.string().max(2000).default(""), text: z.string().max(6000).default("") });

/**
 * POST /api/v1/extension/answers {questions, page, useAi} → {answers: {ref: {answer, source}}}
 * Saved answers first (free, consistent across portals), then AI drafts for the rest.
 */
export const POST = handler(async (req) => {
  const { user, profile, ownerUserId } = await extensionUser(req);
  const input = await body(req, z.object({ questions: z.array(Q).max(40), page: Page, useAi: z.boolean().default(true) }));
  const { found, all } = await findSavedAnswers(profile.id, input.questions);
  const answers: Record<string, { answer: string; source: "saved" | "ai" }> = {};
  for (const [ref, v] of Object.entries(found)) answers[ref] = { answer: v.answer, source: "saved" };

  const rest = input.questions.filter((q) => !answers[q.ref]);
  let ai = false;
  if (rest.length && input.useAi && aiConfigured()) {
    await consume(user.id, "ai");
    try {
      const facts = await safeFactsForAi(profile, ownerUserId);
      const drafted = await answerQuestions({ questions: rest, facts, saved: all, page: input.page });
      for (const [ref, answer] of Object.entries(drafted)) answers[ref] = { answer, source: "ai" };
      const openText = rest.filter((q) => drafted[q.ref] && !q.options?.length);
      await saveAnswers(profile.id, openText.map((q) => ({ question: q.question, answer: drafted[q.ref]! })), "ai");
      ai = true;
    } catch (e) { console.error("ai.answers", e); }
  }
  return ok({ answers, ai, aiAvailable: aiConfigured() });
});

/** PUT {items:[{question, answer}]} — "Remember these answers" from the page the user just completed. */
export const PUT = handler(async (req) => {
  const { profile } = await extensionUser(req);
  const { items } = await body(req, z.object({ items: z.array(z.object({ question: z.string().min(2).max(800), answer: z.string().min(1).max(5000) })).max(40) }));
  await saveAnswers(profile.id, items, "user");
  return ok({ saved: items.length });
});
