import Link from "next/link";
import { Prose, H2, P, UL, Block } from "@/components/public/blocks";
import { COMPANY } from "@/lib/company";

export const metadata = { title: "Privacy notice" };
export default function Privacy() {
  return (
    <Prose title="Privacy notice" updated="30 November 2026" intro={`${COMPANY.name} is the Data Fiduciary for your personal data under India's Digital Personal Data Protection Act, 2023. This notice explains what we collect, why, and the choices you have.`}>
      <Block><H2>What we collect</H2><UL items={[
        "Account: name, mobile number and/or email, sign-in method, language.",
        "Profile facts and documents you add: identity, contact, address, family, category, education, employment, bank and (only if you opt in) health details; photo, signature, resume, certificates.",
        "Activity: applications you track, consents you give, saved answers, plan and usage counts, security and audit logs (IP address, device type).",
        "Payments are handled by our payment processor. We receive your subscription status, never your full card or UPI details.",
      ]} /></Block>
      <Block><H2>Why we use it</H2><UL items={["To fill forms and PDFs you ask us to fill, and to share data with institutions only when you consent.", "To secure your account (OTP, passkeys, fraud prevention) and keep audit records.", "To bill subscriptions and enforce plan limits.", "To send service messages (sign-in codes, receipts, status updates). No marketing without your opt-in."]} /></Block>
      <Block><H2>The browser extension</H2><UL items={[
        "The extension can read the form on the page you're viewing so it can fill it. It does nothing with a page until you press Fill (button, toolbar icon, right-click or shortcut).",
        "When you press Fill, it requests only the values needed for that page from your account. Values are not stored on disk by the extension; your connection token is kept in the extension's local storage.",
        "If AI is on, the labels of fields it couldn't recognise, and the questions on the page, are sent for matching or drafting. Page content beyond that is not collected, and we don't track your browsing.",
      ]} /></Block>
      <Block><H2>AI processing</H2><P>AI features (field matching, answer drafts, resume import) use model providers through our AI gateway, with zero data retention enabled where the provider supports it; providers may not use your data to train models. Field matching sends labels only. Answer drafting sends your non-sensitive profile facts — never Aadhaar, PAN, passport, bank account or other identifiers. You can switch AI off in the extension at any time.</P></Block>
      <Block><H2>Who we share with</H2><UL items={["Institutions — only the fields you approve, with a signed consent receipt you can revoke.", "Service providers that run the Service for us under contract: cloud hosting and database, file storage, email and SMS delivery, payments, AI model providers. They may process data outside India where permitted by law.", "Authorities — only when legally required."]} /></Block>
      <Block><H2>Security</H2><P>Sensitive values are encrypted with a key unique to you; documents are private; revealing or filling sensitive values needs a fresh OTP or passkey; access is logged. No system is perfectly secure — we will notify you and the Data Protection Board of a breach as the law requires.</P></Block>
      <Block><H2>Retention</H2><P>We keep your data while your account is active. When you delete your account we erase it after a 30-day cancellable grace period, except records we must keep by law (for example payment invoices) or to resolve disputes.</P></Block>
      <Block><H2 id="rights">Your rights</H2><UL items={[<>Access, correct and update your data in your <Link className="underline" href="/app/vault">Profile</Link>.</>, <>Export or delete everything in <Link className="underline" href="/app/settings?tab=privacy">Settings</Link>.</>, "Withdraw consent you gave to an institution under Connections.", "Nominate a person to exercise your rights if you die or become incapacitated.", <>Raise a request or grievance via <Link className="underline" href="/dpo">Your data rights</Link>.</>]} /></Block>
      <Block><H2>Children</H2><P>People under 18 use ApplyOnce through a parent or guardian's family profile, with verifiable guardian consent. We don't track children or show them ads.</P></Block>
      <Block><H2>Grievance Officer</H2><P>{COMPANY.grievanceOfficer} · {COMPANY.grievanceEmail} · {COMPANY.address}. We acknowledge within 24 hours and resolve within the period required by law. You may also complain to the Data Protection Board of India.</P></Block>
    </Prose>
  );
}
