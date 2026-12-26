import "server-only";
import { db, t, eq, inArray, getDek, getFacts, dsql } from "@applyonce/db";
import { field, isFactKey, normalize, scopeContains } from "@applyonce/schema";
import { fmtValue } from "@applyonce/ui";

/** Stable key for a free-text question: lowercased words, no punctuation or "required" markers. */
export const questionKey = (q: string) => normalize(q).replace(/\b(required|optional|mandatory)\b/g, "").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 300);

const words = (s: string) => new Set(s.split(" ").filter((w) => w.length > 2));
function similar(a: string, b: string) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let i = 0; for (const w of A) if (B.has(w)) i++;
  return i / (A.size + B.size - i);
}

/** Best previously-saved answer for each question (exact key, else ≥75% word overlap). */
export async function findSavedAnswers(profileId: string, questions: { ref: string; question: string }[]) {
  const rows = await db.select().from(t.savedAnswers).where(eq(t.savedAnswers.profileId, profileId));
  const out: Record<string, { id: string; answer: string }> = {};
  for (const q of questions) {
    const k = questionKey(q.question);
    let best = rows.find((r) => r.questionKey === k);
    if (!best) {
      const scored = rows.map((r) => ({ r, s: similar(k, r.questionKey) })).sort((x, y) => y.s - x.s)[0];
      if (scored && scored.s >= 0.75) best = scored.r;
    }
    if (best) out[q.ref] = { id: best.id, answer: best.answer };
  }
  if (Object.keys(out).length) {
    await db.update(t.savedAnswers).set({ useCount: dsql`${t.savedAnswers.useCount} + 1` })
      .where(inArray(t.savedAnswers.id, [...new Set(Object.values(out).map((x) => x.id))])).catch(() => {});
  }
  return { found: out, all: rows.slice(0, 20).map((r) => ({ question: r.question, answer: r.answer })) };
}

export async function saveAnswers(profileId: string, items: { question: string; answer: string }[], source: "user" | "ai") {
  for (const it of items) {
    const key = questionKey(it.question);
    if (!key || !it.answer.trim()) continue;
    await db.insert(t.savedAnswers).values({ profileId, questionKey: key, question: it.question.trim().slice(0, 500), answer: it.answer.trim().slice(0, 5000), source })
      .onConflictDoUpdate({
        target: [t.savedAnswers.profileId, t.savedAnswers.questionKey],
        // never let an AI draft overwrite something the user wrote themselves
        set: { answer: it.answer.trim().slice(0, 5000), source, updatedAt: new Date() },
        setWhere: source === "ai" ? dsql`${t.savedAnswers.source} = 'ai'` : undefined,
      });
  }
}

/** Non-sensitive, in-scope facts as {label: displayValue}, for drafting answers. */
export async function safeFactsForAi(profile: { id: string; scope: string[] | unknown }, ownerUserId: string) {
  const dek = await getDek(ownerUserId);
  const facts = await getFacts(dek, profile.id);
  const scope = profile.scope as string[];
  const out: Record<string, string> = {};
  for (const f of facts) {
    if (!isFactKey(f.key) || f.value == null || f.value === "") continue;
    const d = field(f.key);
    if (d.sensitive || d.system || d.type === "file_ref" || !scopeContains(scope, f.key)) continue;
    if (/aadhaar|pan$|passport_no|voter_id|driving_licence_no|account_no|ration|udid|abha|apaar/.test(f.key)) continue; // identifiers never go to a model
    const label = f.repeatIndex ? `${d.label.en} #${f.repeatIndex + 1}` : d.label.en;
    out[label] = fmtValue(f.key, f.value);
  }
  return out;
}
