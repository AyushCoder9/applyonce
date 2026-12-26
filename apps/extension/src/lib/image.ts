/**
 * Indian application portals almost always constrain photo/signature uploads
 * ("JPG, 10–50 KB, 200×230 px"). We read those constraints from the text around the
 * file input and re-encode the user's image to fit, instead of making them resize by hand.
 */
export interface UploadLimits { maxBytes?: number; minBytes?: number; width?: number; height?: number; types: string[] }

/** Pure: parse size/dimension/type hints from label + help text + `accept`. */
export function parseUploadLimits(text: string, accept = ""): UploadLimits {
  const t = text.toLowerCase();
  const sizes = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(kb|mb|k\b)/g)].map((m) => Number(m[1]) * (m[2] === "mb" ? 1024 * 1024 : 1024));
  const limits: UploadLimits = { types: acceptTypes(accept, t) };
  if (sizes.length) {
    limits.maxBytes = Math.max(...sizes);
    if (sizes.length > 1 && /(to|between|min|minimum|-|–)/.test(t)) limits.minBytes = Math.min(...sizes);
  }
  const dim = /(\d{2,4})\s*(?:px|pixels)?\s*[x×*]\s*(\d{2,4})\s*(?:px|pixels)?/.exec(t);
  if (dim && /px|pixel|dimension|resolution|size/.test(t)) { limits.width = Number(dim[1]); limits.height = Number(dim[2]); }
  return limits;
}

function acceptTypes(accept: string, text: string): string[] {
  const out = new Set<string>();
  const add = (s: string) => {
    s = s.trim().toLowerCase();
    if (!s) return;
    if (s === ".jpg" || s === ".jpeg" || s === "image/jpeg" || s === "image/jpg") out.add("image/jpeg");
    else if (s === ".png" || s === "image/png") out.add("image/png");
    else if (s === ".pdf" || s === "application/pdf") out.add("application/pdf");
    else if (s === ".webp" || s === "image/webp") out.add("image/webp");
    else if (s === "image/*") { out.add("image/jpeg"); out.add("image/png"); out.add("image/webp"); }
  };
  accept.split(",").forEach(add);
  if (!out.size) {
    if (/\bjpe?g\b/.test(text)) out.add("image/jpeg");
    if (/\bpng\b/.test(text)) out.add("image/png");
    if (/\bpdf\b/.test(text)) out.add("application/pdf");
  }
  return [...out];
}

/** Does `mime` satisfy the field without conversion? Empty `types` = anything goes. */
export const acceptsMime = (limits: UploadLimits, mime: string) => !limits.types.length || limits.types.includes(mime);

/**
 * Re-encode an image as JPEG to satisfy pixel size and byte limits.
 * Exact pixel boxes are centre-cropped (portals reject letterboxing).
 */
export async function fitImage(blob: Blob, limits: UploadLimits): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  let w = limits.width ?? bmp.width, h = limits.height ?? bmp.height;
  if (!limits.width && Math.max(w, h) > 1200) { const s = 1200 / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
  const max = limits.maxBytes ?? Infinity;
  let out: Blob = blob;
  for (let scale = 1, i = 0; i < 8; i++, scale *= 0.85) {
    const cw = Math.max(16, Math.round(w * scale)), ch = Math.max(16, Math.round(h * scale));
    const canvas = document.createElement("canvas"); canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cw, ch);
    // centre-crop to the target aspect ratio
    const target = cw / ch, src = bmp.width / bmp.height;
    const sw = src > target ? bmp.height * target : bmp.width, sh = src > target ? bmp.height : bmp.width / target;
    ctx.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, cw, ch);
    for (let q = 0.92; q >= 0.3; q -= 0.08) {
      out = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), "image/jpeg", q));
      if (out.size <= max) return out;
    }
    if (limits.width) break; // exact pixel size requested: don't shrink further, return best effort
  }
  return out;
}
