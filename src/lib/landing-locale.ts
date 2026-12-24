/** Locale routing for the landing page, kept apart from its copy so other routes stay small. */
export const landingLocales = ["en", "zh"] as const;
export type LandingLocale = (typeof landingLocales)[number];

export const landingPaths: Record<LandingLocale, "/" | "/zh"> = { en: "/", zh: "/zh" };
export const landingHtmlLang: Record<LandingLocale, string> = { en: "en", zh: "zh-CN" };

export function getLandingLocale(pathname: string): LandingLocale | null {
  if (pathname === "/" || pathname === "") return "en";
  if (pathname === "/zh" || pathname === "/zh/") return "zh";
  return null;
}
