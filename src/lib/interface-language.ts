import { baseLocale, isLocale, overwriteGetLocale, type Locale } from "@/paraglide/runtime";

/** Remembers the language a trusted application asked for with `ui_locales` during a flow. */
export const APPLICATION_LANGUAGE_COOKIE = "easy-auth.application-language";

export const htmlLang: Record<Locale, string> = { en: "en", zh: "zh-CN" };
export const languageNames: Record<Locale, string> = { en: "English", zh: "中文" };

function toLocale(tag: string): Locale | undefined {
  const language = tag.trim().toLowerCase().split("-")[0];
  return isLocale(language) ? language : undefined;
}

/** OpenID Connect `ui_locales`: space-separated language tags, most preferred first. */
export function parseUiLocales(value: string | null): Locale | undefined {
  if (!value) return undefined;
  for (const tag of value.split(/\s+/)) {
    const locale = toLocale(tag);
    if (locale) return locale;
  }
  return undefined;
}

function readCookie(request: Request, name: string): string | undefined {
  for (const pair of (request.headers.get("cookie") ?? "").split(";")) {
    const [key, ...value] = pair.trim().split("=");
    if (key === name) return value.join("=");
  }
  return undefined;
}

export function getApplicationLanguage(request: Request): Locale | undefined {
  const requested = parseUiLocales(new URL(request.url).searchParams.get("ui_locales"));
  return requested ?? toLocale(readCookie(request, APPLICATION_LANGUAGE_COOKIE) ?? "");
}

const AUTHORIZE_PATH = "/api/auth/oauth2/authorize";
const APPLICATION_LANGUAGE_MAX_AGE_SECONDS = 60 * 60;

/**
 * Later pages and emails of a flow no longer carry `ui_locales`, so a short-lived cookie does.
 * A flow that starts without the parameter drops what the application before it asked for.
 */
export function rememberApplicationLanguage(request: Request, response: Response): Response {
  const url = new URL(request.url);
  const requested = parseUiLocales(url.searchParams.get("ui_locales"));
  const remembered = readCookie(request, APPLICATION_LANGUAGE_COOKIE);
  const isStale = remembered !== undefined && !requested && url.pathname === AUTHORIZE_PATH;
  if (!requested && !isStale) return response;

  const maxAge = requested ? APPLICATION_LANGUAGE_MAX_AGE_SECONDS : 0;
  const secure = url.protocol === "https:" ? "; Secure" : "";
  response.headers.append(
    "Set-Cookie",
    `${APPLICATION_LANGUAGE_COOKIE}=${requested ?? ""}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`,
  );
  return response;
}

/**
 * The server decides the language once per document. The browser follows that decision instead of
 * repeating it, because it can see neither `Accept-Language` nor the application's request.
 */
export function followDocumentLanguage(): void {
  if (typeof document === "undefined") return;
  const locale = toLocale(document.documentElement.lang) ?? baseLocale;
  overwriteGetLocale(() => locale);
}
