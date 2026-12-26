// Smoke test for the SaaS surfaces against a running app (default http://localhost:3300, demo mode).
// node scripts/smoke-saas.mjs [baseUrl]
import { chromium } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = process.argv[2] ?? "http://localhost:3300";
const out = mkdtempSync(join(tmpdir(), "ao-smoke-"));
const browser = await chromium.launch();
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) failures++; };

async function login(page, phone, next) {
  await page.goto(`${base}/auth/login?next=${encodeURIComponent(next)}`);
  await page.getByPlaceholder("10-digit mobile").fill(phone);
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByLabel("One-time code").click();
  await page.keyboard.type("123456");
  await page.waitForURL((u) => u.pathname.startsWith(next), { timeout: 20000 });
}
async function visit(page, path, expectText) {
  const errors = [];
  page.removeAllListeners("pageerror"); page.on("pageerror", (e) => errors.push(e.message));
  const res = await page.goto(`${base}${path}`);
  if (!path.endsWith(".xml") && !path.endsWith(".txt")) await page.getByText(expectText).first().waitFor({ timeout: 15000 }).catch(() => {});
  const body = await page.locator("body").innerText();
  const ok = res?.status() === 200 && body.includes(expectText) && !errors.length;
  check(ok, `${path} (${res?.status()}) ${errors.join("; ")}${ok ? "" : ` | missing "${expectText}"? ${!body.includes(expectText)} | ${body.slice(0, 160).replace(/\s+/g, " ")}`}`);
  await page.screenshot({ path: join(out, path.replace(/\W+/g, "_") + ".png"), fullPage: true });
}

// public
const pub = await browser.newPage();
for (const [p, txt] of [["/", "Apply anywhere"], ["/pricing", "Simple pricing"], ["/faq", "Frequently asked"], ["/extension", "Fill any form"], ["/contact", "Contact us"], ["/about", "About ApplyOnce"], ["/sitemap.xml", "pricing"], ["/robots.txt", "Disallow"]]) await visit(pub, p, txt);
await pub.goto(`${base}/contact`); await pub.waitForLoadState("networkidle");
await pub.fill("input[name=name]", "Smoke Test"); await pub.fill("input[name=email]", `smoke${Date.now()}@example.com`); await pub.fill("textarea[name=message]", "This is an automated smoke test message.");
await pub.getByRole("button", { name: "Send message" }).click();
check(await pub.getByText("message received").waitFor({ timeout: 10000 }).then(() => true, () => false), "contact form submits");
await visit(pub, "/auth/login", "Email");

// citizen
const ctx = await browser.newContext({ acceptDownloads: true });
const me = await ctx.newPage();
await login(me, "9876543210", "/app");
for (const [p, txt] of [["/app/billing", "Usage this month"], ["/app/answers", "Saved answers"], ["/app/pdf", "Fill a PDF form"], ["/app/extension", "Connected browsers"], ["/app/vault", "from your resume"]]) await visit(me, p, txt);

// PDF filler end to end with a generated AcroForm
const doc = await PDFDocument.create(); const pg = doc.addPage([400, 400]); const form = doc.getForm();
[["Candidate Name", 340], ["Father's Name", 300], ["Date of Birth (DD/MM/YYYY)", 260], ["Email", 220], ["Some unknown box", 180]].forEach(([n, y]) => form.createTextField(n).addToPage(pg, { x: 20, y, width: 300, height: 20 }));
const pdfPath = join(out, "form.pdf"); writeFileSync(pdfPath, await doc.save());
await me.goto(`${base}/app/pdf`); await me.waitForLoadState("networkidle");
await me.setInputFiles("input[type=file]", pdfPath);
await me.getByText("filled from your profile").waitFor({ timeout: 15000 });
const summary = await me.getByText(/fields · \d+ filled/).innerText();
check(/5 fields · 4 filled/.test(summary), `pdf analyze: ${summary}`);
const [dl] = await Promise.all([me.waitForEvent("download"), me.getByRole("button", { name: /Download filled PDF/ }).click()]);
const filledPath = join(out, "filled.pdf"); await dl.saveAs(filledPath);
const filled = (await PDFDocument.load((await import("node:fs")).readFileSync(filledPath))).getForm();
check(filled.getTextField("Candidate Name").getText() === "Aarav Sharma" && filled.getTextField("Date of Birth (DD/MM/YYYY)").getText() === "14/03/2007", `pdf fill: ${filled.getTextField("Candidate Name").getText()} / ${filled.getTextField("Date of Birth (DD/MM/YYYY)").getText()}`);

// answers CRUD
await me.goto(`${base}/app/answers`); await me.waitForLoadState("networkidle");
await me.fill("input[placeholder*='Why do you want']", "Why do you want this scholarship?");
await me.fill("form textarea", "To fund my engineering studies.");
await me.getByRole("button", { name: "Save answer" }).click();
check(await me.getByText("To fund my engineering studies.").count() > 0 || await me.locator("textarea", { hasText: "To fund" }).count() > 0, "saved answer appears");

// admin
const admin = await (await browser.newContext()).newPage();
await login(admin, "9000000000", "/admin");
for (const [p, txt] of [["/admin/users", "Search"], ["/admin/revenue", "Estimated MRR"], ["/admin/inbox", "Smoke Test"]]) await visit(admin, p, txt);

await browser.close();
console.log(`screenshots: ${out}`);
process.exit(failures ? 1 : 0);
