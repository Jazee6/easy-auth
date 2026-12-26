import { createFileRoute } from "@tanstack/react-router";

import { LegalDocumentLayout } from "@/components/legal-document-layout";
import { TermsEn } from "@/components/legal/terms-en";
import { TermsZh } from "@/components/legal/terms-zh";
import { publicPageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

export const Route = createFileRoute("/terms")({
  head: () => publicPageHead(m.legal_terms(), "/terms"),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalDocumentLayout>{getLocale() === "zh" ? <TermsZh /> : <TermsEn />}</LegalDocumentLayout>
  );
}
