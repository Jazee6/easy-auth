import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";

import { OAuthConsent } from "@/components/oauth-consent";
import { RouteError } from "@/components/route-error";
import { getConsentClient } from "@/lib/oauth-server";
import { privatePageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";

const searchSchema = v.object({
  client_id: v.pipe(v.string(), v.nonEmpty()),
  scope: v.optional(v.string(), ""),
  redirect_uri: v.optional(v.string()),
});

export const Route = createFileRoute("/consent")({
  head: () => privatePageHead(m.consent_page_title()),
  validateSearch: (search) => v.parse(searchSchema, search),
  loaderDeps: ({ search }) => ({ clientId: search.client_id }),
  loader: ({ deps }) => getConsentClient({ data: { clientId: deps.clientId } }),
  component: ConsentPage,
  errorComponent: () => (
    <RouteError
      title={m.consent_invalid_title()}
      description={m.consent_invalid_description()}
      action="home"
    />
  ),
});

function ConsentPage() {
  const client = Route.useLoaderData();
  const { scope, redirect_uri: redirectUri } = Route.useSearch();
  const scopes = [...new Set(scope.split(" ").filter(Boolean))];
  return <OAuthConsent client={client} scopes={scopes} redirectUri={redirectUri} />;
}
