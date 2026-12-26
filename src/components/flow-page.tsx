import type { ReactNode } from "react";
import { IdCardIcon } from "lucide-react";

import { LanguageSwitcher } from "@/components/language-switcher";
import { LegalLinks } from "@/components/legal-links";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

interface FlowPageProps {
  title: ReactNode;
  description?: ReactNode;
  /** Replaces the Easy Auth emblem, for example with the requesting application. */
  emblem?: ReactNode;
  /** Replaces the legal links below the document. */
  note?: ReactNode;
  children: ReactNode;
}

/** The centered identity document shared by every page of a sign-in or authorization flow. */
export function FlowPage({ title, description, emblem, note, children }: FlowPageProps) {
  return (
    <main className="flex min-h-svh w-full flex-col items-center justify-center gap-6 p-4 md:p-10">
      <Card variant="document" className="w-full max-w-sm">
        <div aria-hidden="true" className="relative h-24 border-b bg-primary/5">
          <div className="guilloche absolute inset-0 opacity-70" />
          <span className="absolute -bottom-6 left-(--card-spacing) flex size-12 items-center justify-center rounded-full border bg-card text-lg font-semibold text-primary ring-4 ring-card [&_svg]:size-6">
            {emblem ?? <IdCardIcon />}
          </span>
        </div>
        <CardHeader className="pt-4">
          <h1 className="text-xl font-semibold tracking-tight text-balance break-words">{title}</h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
      <footer className="flex w-full max-w-sm flex-col items-center gap-2">
        {note ?? <LegalLinks />}
        <div className="flex items-center gap-1 text-muted-foreground">
          <LanguageSwitcher />
          <ThemeSwitcher />
        </div>
      </footer>
    </main>
  );
}
