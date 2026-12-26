import { documentAllowed } from "@applyonce/schema";
import { db, t, eq } from "@applyonce/db";
import { sampleDocument } from "@applyonce/providers";
import { handler, ApiError, log } from "@/lib/api";
import { getBytes } from "@/lib/storage";
import { extensionUser } from "../../../_auth";

/**
 * GET /api/v1/extension/documents/:id/content — the file bytes, for attaching to a portal's
 * file input. Served by us (not a presigned storage URL) so it works for every storage driver
 * and needs no extra host permission or CORS rule in the extension.
 */
export const GET = handler(async (req, { params }) => {
  const { all, user } = await extensionUser(req);
  const doc = await db.query.documents.findFirst({ where: eq(t.documents.id, params.id!) });
  const profile = all.find((p) => p.id === doc?.profileId);
  if (!doc || !profile || doc.status !== "ready" || !documentAllowed(profile.scope, doc.docType)) throw new ApiError(404, "DOCUMENT_NOT_FOUND");
  let bytes: Uint8Array; let mime = doc.mime;
  if (!doc.storageKey || doc.storageKey.startsWith("mock/")) { const s = sampleDocument(doc.docType, doc.title); bytes = new Uint8Array(s.bytes); mime = s.mime; }
  else bytes = await getBytes(doc.storageKey);
  if (!bytes.length) throw new ApiError(404, "DOCUMENT_CONTENT_NOT_FOUND");
  await log(null, "extension.document.attach", "document", doc.id, { userId: user.id, profileId: doc.profileId });
  const ext = mime === "application/pdf" ? "pdf" : mime.split("/")[1] ?? "bin";
  const name = String((doc.meta as { filename?: string } | null)?.filename ?? `${doc.title}.${ext}`).replace(/[^\w.\- ]+/g, "_");
  return new Response(Uint8Array.from(bytes).buffer, { headers: { "content-type": mime, "x-filename": name, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
});
