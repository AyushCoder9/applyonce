import { db, t, eq } from "@applyonce/db";
import { documentAllowed } from "@applyonce/schema";
import { sha256 } from "@applyonce/crypto";
import { extractText, getDocumentProxy } from "unpdf";
import { handler, citizen, ok, ApiError, log } from "@/lib/api";
import { aiConfigured, extractFacts } from "@/lib/ai";
import { consume } from "@/lib/billing";
import { docKey, putBytes } from "@/lib/storage";

const MAX = 4 * 1024 * 1024; // below the 4.5 MB serverless body limit

/**
 * POST multipart {file: PDF resume/CV} → stores it as a `resume` document and creates an
 * AI extraction with proposed profile facts. Nothing is written to the profile until the
 * user accepts proposals on the document page.
 */
export const POST = handler(async (req) => {
  const a = await citizen(req);
  if (!aiConfigured()) throw new ApiError(503, "AI_NOT_CONFIGURED", "AI import isn't switched on yet. Add your details manually for now.");
  if (!documentAllowed(a.scope, "resume")) throw new ApiError(403, "DOCUMENT_SCOPE_FORBIDDEN");
  const form = await req.formData().catch(() => { throw new ApiError(400, "BAD_FORM"); });
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "FILE_REQUIRED", "Choose a PDF file.");
  if (file.size > MAX) throw new ApiError(413, "FILE_TOO_LARGE", "Use a PDF under 4 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") throw new ApiError(415, "PDF_REQUIRED", "Upload your resume as a PDF.");

  let text = "";
  try { const pdf = await getDocumentProxy(bytes.slice()); text = (await extractText(pdf, { mergePages: true })).text; }
  catch { throw new ApiError(422, "PDF_UNREADABLE", "We couldn't read that PDF. Try exporting it again."); }
  if (text.trim().length < 80) throw new ApiError(422, "PDF_NO_TEXT", "This PDF has no selectable text (it may be a scan). Upload a text PDF.");

  await consume(a.user.id, "ai");
  const proposed = await extractFacts(text);

  const filename = (file.name || "resume.pdf").slice(0, 120);
  const [doc] = await db.insert(t.documents).values({ profileId: a.profile.id, docType: "resume", title: filename.replace(/\.pdf$/i, ""), mime: "application/pdf", size: bytes.length, sha256: sha256(Buffer.from(bytes)), origin: "upload", status: "ready", meta: { filename } }).returning({ id: t.documents.id });
  const key = docKey(a.profile.id, doc!.id, filename);
  await putBytes(key, bytes, "application/pdf");
  await db.update(t.documents).set({ storageKey: key }).where(eq(t.documents.id, doc!.id));
  await db.insert(t.documentExtractions).values({ documentId: doc!.id, provider: "ai", proposedFacts: proposed, confidence: proposed.length ? proposed.reduce((s, p) => s + p.confidence, 0) / proposed.length : 0 });
  await log(a.session, "ai.import_resume", "document", doc!.id, { proposals: proposed.length });
  return ok({ documentId: doc!.id, proposals: proposed.length });
});
