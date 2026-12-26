import { getDek, getFacts } from "@applyonce/db";
import { field, nameParts, scopeContains } from "@applyonce/schema";
import { fmtValue } from "@applyonce/ui";
import { handler, citizen, ok, ApiError } from "@/lib/api";
import { isSteppedUp } from "@/lib/session";
import { aiConfigured, mapFields } from "@/lib/ai";
import { consume } from "@/lib/billing";
import { loadPdf, readFields, textValue, MAX_PDF } from "@/lib/pdf-form";

const PARTS = { "identity.first_name": "first", "identity.middle_name": "middle", "identity.last_name": "last" } as const;

/**
 * POST multipart {file, ai?} → the PDF's fillable fields with proposed values from the
 * active profile. Nothing is stored; the user reviews values before /pdf/fill.
 */
export const POST = handler(async (req) => {
  const a = await citizen(req);
  const form = await req.formData().catch(() => { throw new ApiError(400, "BAD_FORM"); });
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "FILE_REQUIRED", "Choose a PDF form.");
  if (file.size > MAX_PDF) throw new ApiError(413, "FILE_TOO_LARGE", "Use a PDF under 4 MB.");
  const doc = await loadPdf(new Uint8Array(await file.arrayBuffer()));
  const fields = readFields(doc);
  if (!fields.length) return ok({ fields: [], fillable: false });

  let ai = false;
  const unknown = fields.filter((f) => !f.key && f.label.length > 1);
  if (form.get("ai") !== "0" && unknown.length && aiConfigured()) {
    await consume(a.user.id, "ai");
    try {
      const m = await mapFields(unknown.slice(0, 80).map((f, i) => ({ ref: String(i), label: f.label, type: f.type, options: f.options })));
      unknown.slice(0, 80).forEach((f, i) => { if (m[String(i)]) { f.key = m[String(i)]!; f.via = "ai"; } });
      ai = true;
    } catch (e) { console.error("pdf ai map", e); }
  }

  const keys = [...new Set(fields.map((f) => f.key).filter((k): k is string => !!k)), "identity.full_name"];
  const facts = await getFacts(await getDek(a.ownerUserId), a.profile.id, { keys });
  const byKey = new Map(facts.filter((f) => f.repeatIndex === 0).map((f) => [f.key, f]));
  const stepped = isSteppedUp(a.session);
  const out = fields.map((f) => {
    if (!f.key || !scopeContains(a.scope, f.key)) return { ...f, value: "", locked: false };
    const def = field(f.key);
    let raw = byKey.get(f.key)?.value;
    if ((raw == null || raw === "") && f.key in PARTS) { const full = byKey.get("identity.full_name")?.value; if (typeof full === "string") raw = nameParts(full)[PARTS[f.key as keyof typeof PARTS]]; }
    if (def.sensitive && !stepped) return { ...f, value: "", locked: raw != null };
    return { ...f, value: raw == null ? "" : textValue(f.key, raw, fmtValue(f.key, raw as never), f.label), locked: false };
  });
  return ok({ fields: out, fillable: true, ai, aiAvailable: aiConfigured() });
});
