import type { Metadata } from "next";
import { PageHeader } from "@applyonce/ui";
import { requireUser } from "@/lib/session";
import { PdfFiller } from "@/components/saas/pdf-filler";

export const metadata: Metadata = { title: "Fill a PDF form" };

export default async function PdfPage() {
  await requireUser("/app/pdf");
  return (
    <>
      <PageHeader title="Fill a PDF form" subtitle="Upload a fillable PDF — scholarship, admission, bank or KYC. We match every box to your profile, you review, then download the filled copy. The file is processed in memory and never stored." />
      <PdfFiller />
    </>
  );
}
