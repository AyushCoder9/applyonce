import { defineManifest } from "@crxjs/vite-plugin";
import { APP_ORIGINS } from "./src/origins.config";
import pkg from "./package.json" with { type: "json" };

/**
 * MV3 manifest. The fill content script runs in every frame of every page so it can read
 * any application form (portals often embed forms in iframes). It does nothing until the
 * user clicks Fill (pill, popup, shortcut or context menu) — no page data leaves the browser
 * before that, and only labels go to the AI mapper.
 */
export default defineManifest({
  manifest_version: 3,
  name: "ApplyOnce — Autofill any application",
  short_name: "ApplyOnce",
  version: pkg.version,
  description: "Fill exam, scholarship, college, job and KYC forms in one click from your ApplyOnce profile — documents and photos included.",
  icons: { 16: "icon-16.png", 32: "icon-32.png", 48: "icon-48.png", 128: "icon-128.png" },
  action: { default_popup: "src/popup/index.html", default_title: "ApplyOnce — fill this form", default_icon: { 16: "icon-16.png", 32: "icon-32.png" } },
  background: { service_worker: "src/background.ts", type: "module" },
  permissions: ["storage", "activeTab", "scripting", "contextMenus"],
  host_permissions: ["<all_urls>"],
  commands: { "fill-page": { suggested_key: { default: "Alt+Shift+F" }, description: "Fill the form on this page" } },
  content_scripts: [
    { matches: APP_ORIGINS.map((o) => `${o}/*`), js: ["src/content/handshake.ts"], run_at: "document_idle" },
    { matches: ["<all_urls>"], js: ["src/content/fill.ts"], run_at: "document_idle", all_frames: true, match_about_blank: true },
  ],
});
