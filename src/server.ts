import handler from "@tanstack/react-start/server-entry";

import { getApplicationLanguage, rememberApplicationLanguage } from "./lib/interface-language";
import { getLandingLocale } from "./lib/landing-locale";
import { purgeExpiredAuthData } from "./lib/maintenance";
import { withSecurityHeaders } from "./lib/security-headers";
import { defineCustomServerStrategy } from "./paraglide/runtime";
import { paraglideMiddleware } from "./paraglide/server";

// The landing page has one address per language.
defineCustomServerStrategy("custom-landing", {
  getLocale: (request) => (request && getLandingLocale(new URL(request.url).pathname)) || undefined,
});
defineCustomServerStrategy("custom-application", {
  getLocale: (request) => (request ? getApplicationLanguage(request) : undefined),
});

export default {
  async fetch(request) {
    const response = await paraglideMiddleware(request, () => handler.fetch(request));
    return rememberApplicationLanguage(request, withSecurityHeaders(request, response));
  },
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      purgeExpiredAuthData(env.DB, Date.now()).then((result) => {
        console.log("Purged expired auth data", result);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
