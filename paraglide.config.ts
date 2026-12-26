import type { CompilerOptions } from "@inlang/paraglide-js";

/** Shared by the Vite plugin and scripts/compile-messages.ts, so both emit the same runtime. */
export const paraglideOptions = {
  project: "./project.inlang",
  outdir: "./src/paraglide",
  emitTsDeclarations: true,
  cookieName: "easy-auth.language",
  strategy: ["custom-landing", "cookie", "custom-application", "preferredLanguage", "baseLocale"],
} satisfies CompilerOptions;
