import type { ComponentProps } from "react";
import { Link } from "@tanstack/react-router";

import { landingPaths } from "@/lib/landing-locale";
import { getLocale } from "@/paraglide/runtime";

/**
 * Leads to the home page in the current language. The landing page has one address per language,
 * so the document is loaded again instead of keeping the language of this one.
 */
export function HomeLink(props: Omit<ComponentProps<"a">, "href">) {
  return <Link {...props} to={landingPaths[getLocale()]} reloadDocument />;
}
