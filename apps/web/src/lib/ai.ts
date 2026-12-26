import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { REGISTRY, isFactKey, field } from "@applyonce/schema";

/**
 * AI boundary. Three jobs, each with a strict schema and a hard timeout:
 *  - mapFields:   label text → registry key. Sees labels only, never the user's values.
 *  - answer:      drafts answers to free-text questions from non-sensitive profile facts.
 *  - extract:     resume / document text → proposed facts for human review.
 * Routed through Vercel AI Gateway (`AI_GATEWAY_API_KEY`, or OIDC on Vercel).
 */
export const aiConfigured = () => Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN);
const model = () => process.env.AI_MODEL || "anthropic/claude-haiku-5.5";
const TIMEOUT = 25_000;

const KEY_CATALOGUE = REGISTRY.filter((d) => !d.system && !d.sensitive).map((d) => `${d.key} | ${d.type}${d.options ? ` (${d.options.join("/")})` : ""} | ${d.label.en}`).join("\n");

export interface FieldIn { ref: string; label: string; type: string; options?: string[]; context?: string }

/** Map unmatched field labels to fact keys. Returns only valid, type-compatible keys. */
export async function mapFields(fields: FieldIn[]): Promise<Record<string, string>> {
  if (!fields.length) return {};
  const { output } = await generateText({
    model: model(),
    abortSignal: AbortSignal.timeout(TIMEOUT),
    output: Output.object({ schema: z.object({ matches: z.array(z.object({ ref: z.string(), key: z.string().nullable() })) }) }),
    system: "You map web form fields to a fixed catalogue of profile keys. Reply with the best key for each field, or null when no key genuinely fits. Never guess: a wrong fill is worse than an empty one. Free-text questions (why/how/describe) are null.",
    prompt: `Catalogue (key | type | label):\n${KEY_CATALOGUE}\n\nFields:\n${JSON.stringify(fields.map((f) => ({ ref: f.ref, label: f.label.slice(0, 200), type: f.type, options: f.options?.slice(0, 30), section: f.context?.slice(0, 120) })))}`,
  });
  const byRef = new Map(fields.map((f) => [f.ref, f]));
  const out: Record<string, string> = {};
  for (const m of output.matches) {
    const f = byRef.get(m.ref);
    if (!f || !m.key || !isFactKey(m.key)) continue;
    const def = field(m.key);
    if (def.system || def.sensitive || (def.type === "file_ref") !== (f.type === "file")) continue;
    out[m.ref] = m.key;
  }
  return out;
}

export interface QuestionIn { ref: string; question: string; type: string; options?: string[]; maxLength?: number }

/**
 * Draft answers for free-text / choice questions. `facts` must already exclude sensitive
 * values. Answers are drafts the user reviews on the page before submitting.
 */
export async function answerQuestions(input: { questions: QuestionIn[]; facts: Record<string, unknown>; saved: { question: string; answer: string }[]; page: { title: string; url: string; text: string } }) {
  if (!input.questions.length) return {} as Record<string, string>;
  const { output } = await generateText({
    model: model(),
    abortSignal: AbortSignal.timeout(TIMEOUT),
    output: Output.object({ schema: z.object({ answers: z.array(z.object({ ref: z.string(), answer: z.string().nullable() })) }) }),
    system: [
      "You help a person fill an application form. Write in first person as the applicant, plainly and truthfully.",
      "Use ONLY the profile facts and previous answers given. Never invent degrees, employers, numbers, dates, IDs or achievements.",
      "If a question cannot be answered from the facts (e.g. it needs a personal opinion you don't have, an ID, or a legal declaration), return null.",
      "For choice questions return exactly one of the given options. Respect maxLength. Keep open answers under 120 words unless the question asks for more.",
    ].join(" "),
    prompt: JSON.stringify({
      page: { title: input.page.title.slice(0, 200), url: input.page.url.slice(0, 300), context: input.page.text.slice(0, 4000) },
      profile: input.facts,
      previousAnswers: input.saved.slice(0, 15),
      questions: input.questions.map((q) => ({ ref: q.ref, question: q.question.slice(0, 500), type: q.type, options: q.options?.slice(0, 40), maxLength: q.maxLength })),
    }),
  });
  const out: Record<string, string> = {};
  for (const a of output.answers) {
    const q = input.questions.find((x) => x.ref === a.ref);
    if (!q || !a.answer?.trim()) continue;
    if (q.options?.length && !q.options.includes(a.answer)) continue;
    out[a.ref] = q.maxLength ? a.answer.slice(0, q.maxLength) : a.answer;
  }
  return out;
}

const EXTRACTABLE = REGISTRY.filter((d) => !d.system && !d.derived && d.type !== "file_ref" && d.sources.includes("document_extracted"));

/** Resume / certificate text → proposed facts. Callers store these as proposals for review. */
export async function extractFacts(text: string): Promise<{ key: string; value: unknown; confidence: number }[]> {
  const catalogue = EXTRACTABLE.map((d) => `${d.key} | ${d.type}${d.options ? ` (${d.options.join("/")})` : ""} | ${d.label.en}`).join("\n");
  const { output } = await generateText({
    model: model(),
    abortSignal: AbortSignal.timeout(45_000),
    output: Output.object({ schema: z.object({ facts: z.array(z.object({ key: z.string(), value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]), confidence: z.number().min(0).max(1) })) }) }),
    system: "Extract facts about the document's owner into the given catalogue keys. Only include values stated explicitly in the text. Dates as YYYY-MM-DD, years as numbers, percentages as numbers, enums exactly as listed. Skip anything uncertain.",
    prompt: `Catalogue (key | type | label):\n${catalogue}\n\nDocument text:\n${text.slice(0, 24_000)}`,
  });
  const allowed = new Set(EXTRACTABLE.map((d) => d.key));
  return output.facts.filter((f) => allowed.has(f.key) && f.confidence >= 0.5);
}
