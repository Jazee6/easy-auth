import { Link } from "@tanstack/react-router";
import {
  ArrowRightIcon,
  AtSignIcon,
  IdCardIcon,
  KeyRoundIcon,
  LanguagesIcon,
  Link2Icon,
  MonitorSmartphoneIcon,
  ServerIcon,
  ShieldCheckIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

import { DocumentBand } from "@/components/document-band";
import { GithubIcon } from "@/components/github-icon";
import { ThemeSwitcher } from "@/components/theme-switcher";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { languageNames } from "@/lib/interface-language";
import { getLandingContent, REPOSITORY_URL, type FeatureIcon } from "@/lib/landing-content";
import { landingHtmlLang, landingPaths, type LandingLocale } from "@/lib/landing-locale";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages";
import { setLocale } from "@/paraglide/runtime";

const featureIcons: Record<FeatureIcon, LucideIcon> = {
  key: KeyRoundIcon,
  server: ServerIcon,
  shield: ShieldCheckIcon,
  link: Link2Icon,
  monitor: MonitorSmartphoneIcon,
  users: UsersIcon,
};

const standards = ["OAuth 2.1", "OpenID Connect", "PKCE", "WebAuthn", "TOTP"];

interface LandingPageProps {
  locale: LandingLocale;
  hasSession: boolean;
}

export function LandingPage({ locale, hasSession }: LandingPageProps) {
  const { features, steps, questions } = getLandingContent(locale);
  const inLocale = { locale };

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-50 border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4 sm:px-6">
          <Link
            to={landingPaths[locale]}
            className="flex items-center gap-2 font-semibold tracking-tight"
          >
            <IdCardIcon className="size-5" aria-hidden="true" />
            Easy Auth
          </Link>
          <nav
            aria-label={m.landing_nav_label({}, inLocale)}
            className="hidden items-center gap-6 text-sm text-muted-foreground md:flex"
          >
            <a href="#features" className="hover:text-foreground">
              {m.landing_nav_features({}, inLocale)}
            </a>
            <a href="#how-it-works" className="hover:text-foreground">
              {m.landing_nav_steps({}, inLocale)}
            </a>
            <a href="#faq" className="hover:text-foreground">
              {m.landing_nav_faq({}, inLocale)}
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <LandingLanguageLink
              locale={locale}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            />
            <a
              href={REPOSITORY_URL}
              aria-label={m.nav_github({}, inLocale)}
              className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "max-sm:hidden")}
            >
              <GithubIcon />
            </a>
            <ThemeSwitcher />
            <Link
              to={hasSession ? "/profile" : "/login"}
              className={cn(buttonVariants({ size: "sm" }), "ml-1")}
            >
              {hasSession ? m.landing_account({}, inLocale) : m.landing_sign_in({}, inLocale)}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="overflow-hidden border-b">
          <div className="mx-auto grid max-w-5xl items-center gap-14 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.15fr_1fr]">
            <div className="flex flex-col items-start gap-6">
              <h1
                className={cn(
                  "text-4xl font-semibold tracking-tighter text-balance whitespace-pre-line sm:text-5xl",
                  locale === "en" && "lg:text-6xl",
                )}
              >
                {m.landing_hero_title({}, inLocale)}
              </h1>
              <p className="max-w-xl text-pretty text-muted-foreground sm:text-lg">
                {m.landing_hero_description({}, inLocale)}
              </p>
              <LandingActions
                locale={locale}
                hasSession={hasSession}
                repositoryLabel={m.landing_deploy({}, inLocale)}
              />
            </div>
            <HeroDocument locale={locale} />
          </div>
        </section>

        <section aria-labelledby="standards-heading" className="border-b">
          <div className="mx-auto flex max-w-5xl flex-col gap-x-8 gap-y-3 px-4 py-6 text-sm sm:px-6 md:flex-row md:items-center md:justify-between">
            <h2 id="standards-heading" className="text-muted-foreground">
              {m.landing_standards({}, inLocale)}
            </h2>
            <ul className="flex flex-wrap gap-x-8 gap-y-2 font-medium">
              {standards.map((standard) => (
                <li key={standard}>{standard}</li>
              ))}
            </ul>
          </div>
        </section>

        <LandingSection
          id="features"
          title={m.landing_features_title({}, inLocale)}
          description={m.landing_features_description({}, inLocale)}
        >
          <ul className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => {
              const Icon = featureIcons[feature.icon];
              return (
                <li key={feature.title} className="flex flex-col gap-2 border-t pt-5">
                  <Icon className="mb-1 size-5" aria-hidden="true" />
                  <h3 className="font-semibold tracking-tight">{feature.title}</h3>
                  <p className="text-sm text-pretty text-muted-foreground">{feature.description}</p>
                </li>
              );
            })}
          </ul>
        </LandingSection>

        <LandingSection
          id="how-it-works"
          title={m.landing_steps_title({}, inLocale)}
          description={m.landing_steps_description({}, inLocale)}
          className="border-t"
        >
          <ol className="grid gap-4 lg:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="flex">
                <Card className="min-w-0 flex-1">
                  <CardHeader>
                    <span className="text-muted-foreground tabular-nums" aria-hidden="true">
                      {index + 1}
                    </span>
                    <h3 className="font-semibold tracking-tight">{step.title}</h3>
                    <p className="text-sm text-pretty text-muted-foreground">{step.description}</p>
                  </CardHeader>
                  <CardContent className="mt-auto">
                    <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2.5 font-mono text-xs leading-relaxed">
                      <code>{step.code}</code>
                    </pre>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
        </LandingSection>

        <LandingSection id="faq" title={m.landing_faq_title({}, inLocale)} className="border-t">
          <Accordion>
            {questions.map(({ question, answer }) => (
              <AccordionItem key={question}>
                <AccordionTrigger className="text-base">{question}</AccordionTrigger>
                {/* hidden="until-found" keeps answers in the HTML for crawlers and find-in-page. */}
                <AccordionContent hiddenUntilFound>
                  <p className="max-w-prose leading-relaxed text-muted-foreground">{answer}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </LandingSection>

        <section aria-labelledby="cta-heading" className="relative overflow-hidden border-t">
          <div aria-hidden="true" className="guilloche absolute inset-0 opacity-15" />
          <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-6 px-4 py-20 text-center sm:px-6">
            <h2
              id="cta-heading"
              className="text-3xl font-semibold tracking-tighter text-balance sm:text-4xl"
            >
              {m.landing_cta_title({}, inLocale)}
            </h2>
            <p className="max-w-lg text-pretty">{m.landing_cta_description({}, inLocale)}</p>
            <LandingActions
              locale={locale}
              hasSession={hasSession}
              repositoryLabel={m.landing_github({}, inLocale)}
            />
          </div>
        </section>
      </main>

      <footer className="border-t">
        <nav
          aria-label={m.landing_footer_label({}, inLocale)}
          className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-8 text-sm text-muted-foreground sm:px-6"
        >
          <span className="mr-auto font-semibold tracking-tight text-foreground">Easy Auth</span>
          <Link to="/privacy" className="hover:text-foreground">
            {m.legal_privacy({}, inLocale)}
          </Link>
          <Link to="/terms" className="hover:text-foreground">
            {m.legal_terms({}, inLocale)}
          </Link>
          <a href={REPOSITORY_URL} className="hover:text-foreground">
            {m.landing_source({}, inLocale)}
          </a>
        </nav>
      </footer>
    </div>
  );
}

/** A plain link for crawlers; following it also remembers the language for the other pages. */
function LandingLanguageLink({ locale, className }: { locale: LandingLocale; className?: string }) {
  const next: LandingLocale = locale === "en" ? "zh" : "en";
  return (
    <a
      href={landingPaths[next]}
      hrefLang={landingHtmlLang[next]}
      lang={landingHtmlLang[next]}
      aria-label={m.language_switch({ language: languageNames[next] }, { locale: next })}
      className={className}
      onClick={() => void setLocale(next, { reload: false })}
    >
      <LanguagesIcon />
      {languageNames[next]}
    </a>
  );
}

function LandingActions({
  locale,
  hasSession,
  repositoryLabel,
}: LandingPageProps & { repositoryLabel: string }) {
  return (
    <div className="flex flex-wrap gap-3">
      <Link to={hasSession ? "/profile" : "/signup"} className={buttonVariants({ size: "lg" })}>
        {hasSession ? m.landing_account({}, { locale }) : m.landing_sign_up({}, { locale })}
        <ArrowRightIcon data-icon="inline-end" />
      </Link>
      <a href={REPOSITORY_URL} className={buttonVariants({ size: "lg", variant: "outline" })}>
        <GithubIcon data-icon="inline-start" />
        {repositoryLabel}
      </a>
    </div>
  );
}

function LandingSection({
  id,
  title,
  description,
  className,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={cn("scroll-mt-14", className)}>
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-20 sm:px-6">
        <div className="flex max-w-2xl flex-col gap-3">
          <h2
            id={`${id}-heading`}
            className="text-2xl font-semibold tracking-tighter text-balance sm:text-3xl"
          >
            {title}
          </h2>
          {description && <p className="text-pretty text-muted-foreground">{description}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

/** Decorative: the consent document an account sees, lying on a strip of the same print. */
function HeroDocument({ locale }: { locale: LandingLocale }) {
  const inLocale = { locale };
  const permissions = [
    { icon: IdCardIcon, label: m.consent_scope_openid({}, inLocale) },
    { icon: UserIcon, label: m.consent_scope_profile({}, inLocale) },
    { icon: AtSignIcon, label: m.consent_scope_email({}, inLocale) },
  ];

  return (
    <div aria-hidden="true" inert className="relative mx-auto w-full max-w-sm">
      <div className="guilloche absolute top-1/2 left-1/2 h-64 w-screen -translate-x-1/2 -translate-y-1/2 opacity-35 lg:-left-10 lg:translate-x-0" />
      <Card variant="document" className="relative w-full">
        <DocumentBand emblem="AN" />
        <CardHeader className="pt-4">
          <p className="text-xl font-semibold tracking-tight text-balance">
            {m.consent_title({ application: "Acme Notes" }, inLocale)}
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ul className="flex flex-col gap-3">
            {permissions.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3">
                <Icon className="size-4 text-primary" />
                {label}
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-3">
            <span className={buttonVariants({ variant: "outline" })}>
              {m.consent_deny({}, inLocale)}
            </span>
            <span className={buttonVariants()}>{m.consent_allow({}, inLocale)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
