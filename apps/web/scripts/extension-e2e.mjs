// Real-Chromium check of the extension: login → connect → fill a realistic form (labels in tables,
// fieldsets, radio, select, date, file upload with size rules, iframe, captcha + declaration traps).
// Needs: web on :3300 (demo mode, seeded), fixtures served on :3999
//   (cd apps/extension/test/fixtures && python3 -m http.server 3999), extension built to apps/extension/dist.
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ext = fileURLToPath(new URL("../../extension/dist", import.meta.url));
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "ao-ext-")), { channel: "chromium", headless: true, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent("serviceworker");
const page = await ctx.newPage();
const hydration = [];
page.on("console", (m) => { if (/hydrat/i.test(m.text())) hydration.push(m.text().slice(0, 120)); });
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) failures++; };

await page.goto("http://localhost:3300/auth/login?next=/app/extension/connect");
await page.getByPlaceholder("10-digit mobile").fill("9876543210");
await page.getByRole("button", { name: "Send OTP" }).click();
await page.getByLabel("One-time code").click();
await page.keyboard.type("123456");
await page.waitForURL(/extension\/connect/, { timeout: 20000 });
await page.waitForLoadState("networkidle");
await page.getByRole("button", { name: /connect/i }).first().click();
await page.waitForTimeout(1500);
const auth = await sw.evaluate(() => chrome.storage.local.get("applyonce"));
check(!!auth.applyonce?.token, "extension connected via handshake");
check(!hydration.length, `no hydration errors on the app with the extension installed ${hydration.join(" | ")}`);

await page.goto("http://localhost:3999/scholarship-form.html");
await page.waitForTimeout(1500);
check(await page.locator("#applyonce-ui-host").count() === 1, "fill pill offered on the form");
const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: "http://localhost:3999/*" }))[0].id);
const summaries = await sw.evaluate(async (id) => (await chrome.scripting.executeScript({ target: { tabId: id, allFrames: true }, func: () => globalThis.__applyonce?.fill() })).map((r) => r.result), tabId);
const v = await page.evaluate(() => {
  const $ = (s) => document.querySelector(s);
  return { name: $("#cn").value, first: $("[name=fn]").value, dob: $("[name=dob]").value, gender: $("#g").value, cat: $("input[name=cat]:checked")?.value ?? null,
    email: $("#em").value, mobile: $("#mb").value, father: $("#fa").value, fatherOcc: $("#fo").value, addr: $("[name=addr1]").value, dist: $("[name=dist]").value,
    pin: $("[name=pin]").value, p12: $("#p12").value, b10: $("#b10").value, photo: $("#ph").files[0] ? { size: $("#ph").files[0].size, type: $("#ph").files[0].type } : null,
    decl: $("#decl").checked, captcha: $("#cap").value };
});
console.log(JSON.stringify(v));
check(v.name === "Aarav Sharma" && v.first === "Aarav", "names");
check(/^\d{2}\/\d{2}\/\d{4}$/.test(v.dob), `date formatted for DD/MM/YYYY (${v.dob})`);
check(v.gender === "1" && v.cat === "OBC", "select + radio matched by label");
check(v.mobile.length === 10 && v.email.includes("@"), "contact");
check(!!v.father && !!v.fatherOcc && v.father !== v.name, "father's section kept separate from applicant");
check(!!v.addr && !!v.dist && /^\d{6}$/.test(v.pin), "address in a table layout");
check(!!v.p12 && !!v.b10, "education");
check(v.photo?.type === "image/jpeg" && v.photo.size <= 50 * 1024, `photo attached and within 50 KB (${v.photo?.size})`);
check(!v.decl && !v.captcha, "declaration and captcha untouched");
check(summaries.length === 2, `both frames processed (${JSON.stringify(summaries.map((s) => s?.filled))})`);
await page.screenshot({ path: join(tmpdir(), "ao-ext-fill.png"), fullPage: true });
await ctx.close();
process.exit(failures ? 1 : 0);
