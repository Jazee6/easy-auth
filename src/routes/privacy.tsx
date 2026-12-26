import { createFileRoute } from "@tanstack/react-router";

import { LegalDocumentLayout } from "@/components/legal-document-layout";
import { PrivacyEn } from "@/components/legal/privacy-en";
import { PrivacyZh } from "@/components/legal/privacy-zh";
import { publicPageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

export const Route = createFileRoute("/privacy")({
  head: () => publicPageHead(m.legal_privacy(), "/privacy"),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalDocumentLayout>
      {getLocale() === "zh" ? <PrivacyZh /> : <PrivacyEn />}
    </LegalDocumentLayout>
  );
}
