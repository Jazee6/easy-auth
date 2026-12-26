import { m } from "@/paraglide/messages";

import {
  landingHtmlLang,
  landingLocales,
  landingPaths,
  type LandingLocale,
} from "./landing-locale";
import { OFFICIAL_SITE_URL } from "./official-site";

/**
 * Copy for the product landing page. Only the official instance shows it, so its
 * canonical URLs always point at the official site.
 */
export const REPOSITORY_URL = "https://github.com/Jazee6/easy-auth";
export const LICENSE_URL = "https://www.apache.org/licenses/LICENSE-2.0";

const landingOgLocale: Record<LandingLocale, string> = { en: "en_US", zh: "zh_CN" };

export type FeatureIcon = "key" | "shield" | "link" | "server" | "monitor" | "users";

type PlainMessage = (
  inputs?: Record<string, never>,
  options?: { locale?: LandingLocale },
) => string;

const features: { icon: FeatureIcon; title: PlainMessage; description: PlainMessage }[] = [
  {
    icon: "key",
    title: m.landing_feature_methods,
    description: m.landing_feature_methods_description,
  },
  {
    icon: "server",
    title: m.landing_feature_oauth,
    description: m.landing_feature_oauth_description,
  },
  {
    icon: "shield",
    title: m.landing_feature_two_factor,
    description: m.landing_feature_two_factor_description,
  },
  {
    icon: "link",
    title: m.landing_feature_linking,
    description: m.landing_feature_linking_description,
  },
  {
    icon: "monitor",
    title: m.landing_feature_sessions,
    description: m.landing_feature_sessions_description,
  },
  {
    icon: "users",
    title: m.landing_feature_admin,
    description: m.landing_feature_admin_description,
  },
];

const steps: { title: PlainMessage; description: PlainMessage; code: string }[] = [
  {
    title: m.landing_step_deploy,
    description: m.landing_step_deploy_description,
    code: "bun install\nbun run deploy",
  },
  {
    title: m.landing_step_register,
    description: m.landing_step_register_description,
    code: "Acme Notes\nhttps://acme.example/callback",
  },
  {
    title: m.landing_step_connect,
    description: m.landing_step_connect_description,
    code: "/.well-known/openid-configuration",
  },
];

const questions: { question: PlainMessage; answer: PlainMessage }[] = [
  { question: m.landing_faq_what, answer: m.landing_faq_what_answer },
  { question: m.landing_faq_free_tier, answer: m.landing_faq_free_tier_answer },
  { question: m.landing_faq_methods, answer: m.landing_faq_methods_answer },
  { question: m.landing_faq_integrate, answer: m.landing_faq_integrate_answer },
  { question: m.landing_faq_compare, answer: m.landing_faq_compare_answer },
  { question: m.landing_faq_price, answer: m.landing_faq_price_answer },
];

/** The address decides the language here, so the locale is passed on instead of looked up. */
export function getLandingContent(locale: LandingLocale) {
  return {
    features: features.map(({ icon, title, description }) => ({
      icon,
      title: title({}, { locale }),
      description: description({}, { locale }),
    })),
    steps: steps.map(({ title, description, code }) => ({
      title: title({}, { locale }),
      description: description({}, { locale }),
      code,
    })),
    questions: questions.map(({ question, answer }) => ({
      question: question({}, { locale }),
      answer: answer({}, { locale }),
    })),
  };
}

function officialUrl(path: string): string {
  return new URL(path, OFFICIAL_SITE_URL).href;
}

/** Serializes JSON-LD so it cannot close the surrounding <script> element. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function buildLandingJsonLd(locale: LandingLocale) {
  const content = getLandingContent(locale);
  const url = officialUrl(landingPaths[locale]);
  const inLanguage = landingHtmlLang[locale];

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${officialUrl("/")}#website`,
        name: "Easy Auth",
        url: officialUrl("/"),
        inLanguage: landingLocales.map((l) => landingHtmlLang[l]),
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${officialUrl("/")}#software`,
        name: "Easy Auth",
        url,
        description: m.landing_meta_description({}, { locale }),
        applicationCategory: "SecurityApplication",
        applicationSubCategory: "Identity and access management",
        operatingSystem: "Cloudflare Workers",
        image: officialUrl("/og-image.png"),
        license: LICENSE_URL,
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        featureList: content.features.map((item) => item.title),
        sameAs: [REPOSITORY_URL],
        inLanguage,
      },
      {
        "@type": "SoftwareSourceCode",
        name: "Easy Auth",
        codeRepository: REPOSITORY_URL,
        programmingLanguage: "TypeScript",
        runtimePlatform: "Cloudflare Workers",
        license: LICENSE_URL,
        targetProduct: { "@id": `${officialUrl("/")}#software` },
      },
      {
        "@type": "FAQPage",
        url,
        inLanguage,
        mainEntity: content.questions.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };
}

export function landingPageHead(locale: LandingLocale) {
  const title = m.landing_meta_title({}, { locale });
  const description = m.landing_meta_description({}, { locale });
  const url = officialUrl(landingPaths[locale]);
  const image = officialUrl("/og-image.png");
  const alternateLocale = locale === "en" ? "zh" : "en";

  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index, follow" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: image },
      { property: "og:image:alt", content: m.landing_image_alt({}, { locale }) },
      { property: "og:locale", content: landingOgLocale[locale] },
      { property: "og:locale:alternate", content: landingOgLocale[alternateLocale] },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
    ],
    links: [
      { rel: "canonical", href: url },
      ...landingLocales.map((l) => ({
        rel: "alternate",
        hrefLang: landingHtmlLang[l],
        href: officialUrl(landingPaths[l]),
      })),
      { rel: "alternate", hrefLang: "x-default", href: officialUrl("/") },
    ],
    scripts: [
      { type: "application/ld+json", children: serializeJsonLd(buildLandingJsonLd(locale)) },
    ],
  };
}
