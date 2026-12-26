/**
 * Which ApplyOnce servers this build trusts. The first entry is the default app URL.
 * Build for production with NEXT_PUBLIC_APP_URL=https://your-domain (root .env is loaded by `pnpm build`).
 * APPLYONCE_EXTENSION_ORIGINS adds more, comma-separated (e.g. a staging domain).
 */
const clean = (u: string) => u.trim().replace(/\/$/, "");
const primary = clean(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3300");
const extra = (process.env.APPLYONCE_EXTENSION_ORIGINS ?? "").split(",").map(clean).filter(Boolean);
export const APP_ORIGINS = [...new Set([primary, ...extra, ...(process.env.NODE_ENV === "production" && !primary.startsWith("http://localhost") ? [] : ["http://localhost:3300"])])];
