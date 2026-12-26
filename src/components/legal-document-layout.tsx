import { Link } from "@tanstack/react-router";
import { IdCardIcon } from "lucide-react";

import { HomeLink } from "@/components/home-link";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { m } from "@/paraglide/messages";

interface LegalDocumentLayoutProps {
  children: React.ReactNode;
}

export function LegalDocumentLayout({ children }: LegalDocumentLayoutProps) {
  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-50 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-6">
          <HomeLink className="flex items-center gap-2 font-semibold tracking-tight">
            <IdCardIcon className="size-5" aria-hidden="true" />
            Easy Auth
          </HomeLink>
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeSwitcher />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-12 sm:py-16">
        <article className="typeset typeset-docs">{children}</article>
      </main>

      <footer className="border-t">
        <nav
          aria-label={m.legal_nav()}
          className="mx-auto flex max-w-3xl items-center gap-5 px-6 py-6 text-sm text-muted-foreground"
        >
          <Link to="/privacy" className="hover:text-foreground">
            {m.legal_privacy()}
          </Link>
          <Link to="/terms" className="hover:text-foreground">
            {m.legal_terms()}
          </Link>
        </nav>
      </footer>
    </div>
  );
}
