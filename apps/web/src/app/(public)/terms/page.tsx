import Link from "next/link";
import { Prose, H2, P, UL, Block } from "@/components/public/blocks";
import { COMPANY } from "@/lib/company";

export const metadata = { title: "Terms of service" };
export default function Terms() {
  return (
    <Prose title="Terms of service" updated="30 November 2026" intro={`These terms are an agreement between you and ${COMPANY.name} ("ApplyOnce", "we") for the ApplyOnce website, apps, browser extension and APIs (the "Service"). By creating an account or using the Service you accept them.`}>
      <Block><H2>1. What ApplyOnce does — and doesn't</H2><UL items={[
        "ApplyOnce stores information and documents you choose to add, and helps you fill application forms on third-party websites and PDFs.",
        "We are not the institution you are applying to. We do not decide eligibility, guarantee admission, employment, scholarships or any outcome, and we never submit an application on your behalf.",
        "You must review every filled field before you submit. You are responsible for the accuracy of what you submit and for each portal's own rules and deadlines.",
        "AI features produce drafts. They can be wrong. Treat them as suggestions and edit them before use.",
      ]} /></Block>
      <Block><H2>2. Your account</H2><UL items={[
        "You must be at least 18, or use the Service through a parent or guardian's family profile.",
        "Keep your sign-in codes, passkeys and extension connections private. Tell us immediately at " + COMPANY.supportEmail + " if you suspect misuse.",
        "Only add information about yourself, or about family members you are legally entitled to act for.",
      ]} /></Block>
      <Block><H2>3. Acceptable use</H2><P>Don't use the Service to impersonate anyone, submit false information, bypass a website's captcha or security controls, scrape or overload third-party sites, or break any law. We may suspend accounts that do.</P></Block>
      <Block><H2>4. Plans, payments and refunds</H2><UL items={[
        "The Free plan is free with monthly usage limits shown on the Pricing page. Limits reset on the 1st of each month (UTC).",
        "Pro is a subscription billed monthly or yearly in advance through our payment processor. It renews automatically until you cancel.",
        "Cancel any time in Plan & billing; you keep Pro until the end of the paid period. No partial refunds for unused time, except: if you're unhappy with your first Pro payment, ask within 7 days for a full refund.",
        "Prices may change with at least 30 days' notice before your next renewal. Prices are in INR and include applicable taxes unless stated otherwise.",
        "Fair use: Pro limits exist to prevent abuse; we'll contact you before restricting a genuine user.",
      ]} /></Block>
      <Block><H2>5. Your content</H2><P>You own the information and documents you add. You give us permission to store, process and display them only to provide the Service to you and to the institutions you explicitly share with. See the <Link className="underline" href="/privacy">Privacy notice</Link>.</P></Block>
      <Block><H2>6. Third-party websites and institutions</H2><P>Portals and institutions are run by others. Their terms apply to your applications. Websites change; the extension may not fill every field correctly on every site.</P></Block>
      <Block><H2>7. Availability and changes</H2><P>We work to keep the Service available but don't promise it will be uninterrupted. We may change or discontinue features; if we discontinue a paid feature we'll refund the unused part of your subscription.</P></Block>
      <Block><H2>8. Liability</H2><P>To the extent the law allows, the Service is provided "as is", and our total liability for any claim is limited to the amount you paid us in the 12 months before the claim. We are not liable for missed deadlines, rejected applications, or decisions made by third parties.</P></Block>
      <Block><H2>9. Ending the agreement</H2><P>You can delete your account any time in Settings. We may suspend or end accounts that break these terms, with notice where reasonable.</P></Block>
      <Block><H2>10. Law and disputes</H2><P>These terms are governed by the laws of India. Contact our Grievance Officer first ({COMPANY.grievanceOfficer}, {COMPANY.grievanceEmail}); we respond within the timelines required by law. Courts at our registered office location have jurisdiction.</P></Block>
      <Block><H2>Contact</H2><P>{COMPANY.name}, {COMPANY.address}. Email {COMPANY.supportEmail}.</P></Block>
    </Prose>
  );
}
