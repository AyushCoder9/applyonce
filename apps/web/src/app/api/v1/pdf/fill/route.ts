import { z } from "zod";
import { handler, citizen, ApiError, log } from "@/lib/api";
import { consume } from "@/lib/billing";
import { loadPdf, fillFields, MAX_PDF } from "@/lib/pdf-form";

/** POST multipart {file, values: JSON {fieldName: text}, flatten} → the filled PDF (never stored). */
export const POST = handler(async (req) => {
  const a = await citizen(req);
  const form = await req.formData().catch(() => { throw new ApiError(400, "BAD_FORM"); });
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "FILE_REQUIRED");
  if (file.size > MAX_PDF) throw new ApiError(413, "FILE_TOO_LARGE", "Use a PDF under 4 MB.");
  let values: Record<string, string>;
  try { values = z.record(z.string().max(300), z.string().max(5000)).parse(JSON.parse(String(form.get("values") ?? "{}"))); }
  catch { throw new ApiError(422, "VALUES_INVALID"); }
  await consume(a.user.id, "pdf");
  const doc = await loadPdf(new Uint8Array(await file.arrayBuffer()));
  const { filled, skipped } = fillFields(doc, values, form.get("flatten") === "1");
  const bytes = await doc.save();
  await log(a.session, "pdf.fill", "user", a.user.id, { filled, skipped: skipped.length });
  const name = (file.name || "form.pdf").replace(/\.pdf$/i, "").replace(/[^\w.\- ]+/g, "_").slice(0, 80);
  return new Response(Uint8Array.from(bytes).buffer, { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${name}-filled.pdf"`, "x-filled": String(filled), "x-skipped": String(skipped.length), "cache-control": "no-store" } });
});
