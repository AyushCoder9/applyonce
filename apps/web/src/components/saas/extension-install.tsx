import Link from "next/link";
import { Globe as Chrome, Download, Keyboard, MousePointerClick, ShieldCheck, Sparkles, Upload } from "lucide-react";

const STORE = process.env.NEXT_PUBLIC_EXTENSION_STORE_URL;

/** Install + how-it-works block shared by the public /extension page and /app/extension. */
export function ExtensionInstall({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Chrome className="size-5 text-brand-600" />Install in 1 minute</h2>
        <ol className="mt-4 grid gap-3 text-sm">
          {STORE ? (
            <Step n={1} title="Add to Chrome"><a href={STORE} target="_blank" rel="noreferrer" className="cta mt-2 inline-flex items-center gap-2 px-4 py-2"><Chrome className="size-4" />Add from Chrome Web Store</a><div className="mt-1 text-xs text-ink-3">Works in Chrome, Edge, Brave and Arc.</div></Step>
          ) : (
            <Step n={1} title="Download and load the extension">
              <a href="/downloads/applyonce-extension.zip" download className="cta mt-2 inline-flex items-center gap-2 px-4 py-2"><Download className="size-4" />Download for Chrome / Edge</a>
              <div className="mt-2 text-xs text-ink-2">Unzip it → open <code>chrome://extensions</code> → turn on <b>Developer mode</b> → <b>Load unpacked</b> → choose the unzipped folder. (A one-click Chrome Web Store listing is on its way.)</div>
            </Step>
          )}
          <Step n={2} title="Connect your account">{signedIn ? <Link href="/app/extension/connect" className="text-brand-600 underline">Connect this browser</Link> : <><Link href="/auth/login?mode=register&next=/app/extension/connect" className="text-brand-600 underline">Create your free account</Link>, then press Connect.</>}</Step>
          <Step n={3} title="Open any application form and press Fill">Use the floating <b>⚡ Fill</b> button, the toolbar icon, right-click → <i>Fill this form</i>, or <kbd className="rounded border border-line px-1">Alt</kbd>+<kbd className="rounded border border-line px-1">Shift</kbd>+<kbd className="rounded border border-line px-1">F</kbd>.</Step>
        </ol>
      </section>
      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Sparkles className="size-5 text-brand-600" />What it fills</h2>
        <ul className="mt-3 grid gap-3 text-sm text-ink-2">
          <Li icon={<MousePointerClick className="size-4" />}>Text, dropdowns, radio buttons, dates and checkboxes — on any website, including forms inside iframes.</Li>
          <Li icon={<Upload className="size-4" />}>Photo, signature, resume and certificates from your Documents — photos auto-resized to the portal's KB and pixel rules.</Li>
          <Li icon={<Sparkles className="size-4" />}>Essay and screening questions from your saved answers, or an AI draft (highlighted in purple for you to review).</Li>
          <Li icon={<Keyboard className="size-4" />}>Multi-step forms: press Fill again on each step.</Li>
          <Li icon={<ShieldCheck className="size-4 text-verified-500" />}>Never submits for you. Never touches captcha, OTP, password or declaration checkboxes. Sensitive values (PAN, income) need a fresh OTP.</Li>
        </ul>
      </section>
    </div>
  );
}
const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <li className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-pill bg-brand-50 text-xs font-bold text-brand-700">{n}</span><div><div className="font-semibold text-ink">{title}</div><div className="text-ink-2">{children}</div></div></li>
);
const Li = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => <li className="flex gap-2"><span className="mt-0.5 shrink-0 text-brand-600">{icon}</span><span>{children}</span></li>;
