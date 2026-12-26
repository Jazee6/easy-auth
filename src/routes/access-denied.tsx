import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { m } from "@/paraglide/messages";

import { AccessDenied } from "@/components/access-denied";
import { RouteError } from "@/components/route-error";
import { getConsentClient } from "@/lib/oauth-server";
import { privatePageHead } from "@/lib/page-metadata";

const searchSchema = v.object({
  client_id: v.pipe(v.string(), v.nonEmpty()),
});

export const Route = createFileRoute("/access-denied")({
  head: () => privatePageHead(m.denied_page_title()),
  validateSearch: (search) => v.parse(searchSchema, search),
  loaderDeps: ({ search }) => ({ clientId: search.client_id }),
  loader: ({ deps }) => getConsentClient({ data: { clientId: deps.clientId } }),
  component: AccessDeniedPage,
  errorComponent: () => (
    <RouteError
      title={m.consent_invalid_title()}
      description={m.consent_invalid_description()}
      action="home"
    />
  ),
});

function AccessDeniedPage() {
  const client = Route.useLoaderData();
  return <AccessDenied applicationName={client.name} accountEmail={client.account.email} />;
}
