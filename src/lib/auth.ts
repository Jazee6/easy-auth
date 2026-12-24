import { env, waitUntil } from "cloudflare:workers";

import { assertProductionAuthEnvironment, type AuthEnvironment } from "./auth-environment";
import { createEasyAuth } from "./auth-factory";
import { resolveTurnstileSiteKey } from "./turnstile-site-key";

const environment = env as AuthEnvironment;
if (import.meta.env.PROD) {
  assertProductionAuthEnvironment({
    ...environment,
    TURNSTILE_SITE_KEY: resolveTurnstileSiteKey(environment),
  });
}

export const auth = createEasyAuth({
  environment,
  waitUntil,
});
