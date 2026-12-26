import { db, t, eq, and, desc, getDek, getFacts } from "@applyonce/db";
import { field, isFactKey, scopeContains, documentTypeForKey, documentAllowed, nameParts } from "@applyonce/schema";
import { fmtValue } from "@applyonce/ui";
import { MOCK_OTP } from "@applyonce/providers";
import { handler, ok, ApiError } from "@/lib/api";
import { consume } from "@/lib/billing";
import { demoMode } from "@/lib/mode";
import { extensionUser } from "../_auth";

const NAME_PARTS: Record<string, "first" | "middle" | "last"> = { "identity.first_name": "first", "identity.middle_name": "middle", "identity.last_name": "last" };

/**
 * GET /api/v1/extension/fill-plan?recipe=<id>&profile=<id>&keys=a,b,c
 * Values are decrypted server-side and returned once, over TLS — never cached on disk by
 * the extension. Sensitive facts need a fresh step-up (passkey/OTP in the last 5 minutes,
 * or the fixed sandbox OTP while SMS is in mock mode). File keys resolve to documents the
 * extension can attach. Each call counts as one page autofill against the plan.
 */
export const GET = handler(async (req) => {
  const { user, profile, ownerUserId, extSession } = await extensionUser(req);
  const url = new URL(req.url);
  const keys = [...new Set((url.searchParams.get("keys") ?? "").split(",").map((k) => k.trim()).filter(Boolean))].slice(0, 250);
  if (!keys.length) throw new ApiError(400, "KEYS_REQUIRED", "Pass ?keys=fact.key,fact.key2");
  await consume(user.id, "autofill");
  const stepUp = req.headers.get("x-applyonce-step-up") ?? "";
  const mockSms = demoMode();
  const steppedUp = (mockSms && stepUp === MOCK_OTP) || (!!extSession.steppedUpAt && Date.now() - extSession.steppedUpAt.getTime() < 300000);

  const dek = await getDek(ownerUserId);
  const wanted = [...new Set([...keys, ...(keys.some((k) => NAME_PARTS[k]) ? ["identity.full_name"] : [])])];
  const facts = await getFacts(dek, profile.id, { keys: wanted });
  const byKey = new Map(facts.filter((f) => f.repeatIndex === 0).map((f) => [f.key, f]));

  const values: Record<string, { value: unknown; source: string; verifiedBy: string | null }> = {};
  const labels: Record<string, string> = {};
  const files: Record<string, { id: string; title: string; mime: string }> = {};
  const missing: string[] = [];
  const locked: string[] = [];

  for (const key of keys) {
    if (!isFactKey(key) || field(key).system || !scopeContains(profile.scope, key)) { missing.push(key); continue; }
    const def = field(key);
    if (def.type === "file_ref") {
      const doc = await documentFor(profile.id, profile.scope, key, byKey.get(key)?.value);
      if (doc) files[key] = doc; else missing.push(key);
      continue;
    }
    let fact = byKey.get(key);
    if ((!fact || fact.value == null || fact.value === "") && NAME_PARTS[key]) {
      const full = byKey.get("identity.full_name");
      const part = typeof full?.value === "string" ? nameParts(full.value)[NAME_PARTS[key]!] : "";
      if (full && part) fact = { ...full, key, value: part };
    }
    if (!fact || (fact.expiresAt && new Date(fact.expiresAt).getTime() <= Date.now()) || fact.value == null || fact.value === "") { missing.push(key); continue; }
    if (def.sensitive && !steppedUp) { locked.push(key); missing.push(key); continue; }
    values[key] = { value: fact.value, source: fact.source, verifiedBy: fact.verifiedBy ?? null };
    labels[key] = fmtValue(key, fact.value);
  }

  return ok({ profile: { id: profile.id, displayName: profile.displayName, kind: profile.kind }, values, labels, files, missing, locked });
});

/** The document a file field should receive: the one the fact points to, else the newest of the matching type. */
async function documentFor(profileId: string, scope: string[] | unknown, key: string, factValue: unknown) {
  const type = documentTypeForKey(key);
  const cols = { id: t.documents.id, title: t.documents.title, mime: t.documents.mime, docType: t.documents.docType, status: t.documents.status, profileId: t.documents.profileId };
  let doc = typeof factValue === "string" ? (await db.select(cols).from(t.documents).where(eq(t.documents.id, factValue)).limit(1))[0] : undefined;
  if (!doc && type) doc = (await db.select(cols).from(t.documents).where(and(eq(t.documents.profileId, profileId), eq(t.documents.docType, type), eq(t.documents.status, "ready"))).orderBy(desc(t.documents.createdAt)).limit(1))[0];
  if (!doc || doc.profileId !== profileId || doc.status !== "ready" || !documentAllowed(scope as string[], doc.docType)) return null;
  return { id: doc.id, title: doc.title, mime: doc.mime };
}
