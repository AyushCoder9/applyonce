import Link from "next/link";

const NAV = [["/extension", "Extension"], ["/pricing", "Pricing"], ["/for-institutions", "For institutions"], ["/faq", "FAQ"]] as const;

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-3 px-4 py-3 md:px-6">
          <Link href="/" className="flex items-center gap-2"><img src="/icon.svg" alt="" className="size-8 rounded-lg" /><span className="font-display text-xl font-bold">ApplyOnce</span></Link>
          <nav aria-label="Main" className="hidden items-center gap-5 text-sm font-medium md:flex">
            {NAV.map(([href, label]) => <Link key={href} href={href} className="text-ink-2 hover:text-ink">{label}</Link>)}
          </nav>
          <div className="flex items-center gap-2 text-sm font-medium">
            <Link href="/auth/login" className="rounded-pill px-3 py-2 hover:bg-surface-2">Log in</Link>
            <Link href="/auth/login?mode=register" className="cta px-4 py-2">Get started free</Link>
            <details className="relative md:hidden">
              <summary aria-label="Menu" className="cursor-pointer list-none rounded-md p-2">☰</summary>
              <nav aria-label="Mobile" className="absolute right-0 top-11 z-50 grid min-w-48 gap-1 rounded-xl border border-line bg-surface p-2 shadow-lg">
                {NAV.map(([href, label]) => <Link key={href} href={href} className="rounded-md px-3 py-2 hover:bg-surface-2">{label}</Link>)}
                <Link href="/contact" className="rounded-md px-3 py-2 hover:bg-surface-2">Contact</Link>
              </nav>
            </details>
          </div>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid w-full max-w-[1120px] gap-8 px-4 py-12 text-sm text-ink-2 sm:grid-cols-2 md:grid-cols-5 md:px-6">
          <div className="md:col-span-2"><div className="font-display text-lg font-bold text-ink">ApplyOnce</div><p className="mt-2 max-w-xs">Fill your details once. Apply to any exam, scholarship, college or job in one click.</p><p className="mt-1 hi">एक बार भरें। कहीं भी आवेदन करें।</p></div>
          <FooterCol title="Product" links={[["/extension", "Browser extension"], ["/pricing", "Pricing"], ["/faq", "FAQ"], ["/demo", "Live demo"], ["/status", "Status"]]} />
          <FooterCol title="Company" links={[["/about", "About"], ["/for-institutions", "For institutions"], ["/contact", "Contact"], ["/partner/onboarding", "Partner sign-up"]]} />
          <FooterCol title="Legal & trust" links={[["/privacy", "Privacy"], ["/terms", "Terms"], ["/security", "Security"], ["/dpo", "Your data rights (DPDP)"]]} />
        </div>
        <div className="border-t border-line"><div className="mx-auto flex w-full max-w-[1120px] flex-wrap justify-between gap-2 px-4 py-4 text-xs text-ink-3 md:px-6"><span>© {new Date().getFullYear()} ApplyOnce. Made in India.</span><span>Never sells your data · No ads · Cancel any time</span></div></div>
      </footer>
    </div>
  );
}
const FooterCol = ({ title, links }: { title: string; links: readonly (readonly [string, string])[] }) => (
  <div className="grid content-start gap-2"><span className="font-semibold text-ink">{title}</span>{links.map(([h, l]) => <Link key={h} href={h} className="hover:text-ink">{l}</Link>)}</div>
);
