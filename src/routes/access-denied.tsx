import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";

import { AccessDenied } from "@/components/access-denied";
import { RouteError } from "@/components/route-error";
import { getConsentClient } from "@/lib/oauth-server";
import { privatePageHead } from "@/lib/page-metadata";

const searchSchema = v.object({
  client_id: v.pipe(v.string(), v.nonEmpty()),
});

export const Route = createFileRoute("/access-denied")({
  head: () => privatePageHead("No access"),
  validateSearch: (search) => v.parse(searchSchema, search),
  loaderDeps: ({ search }) => ({ clientId: search.client_id }),
  loader: ({ deps }) => getConsentClient({ data: { clientId: deps.clientId } }),
  component: AccessDeniedPage,
  errorComponent: () => (
    <RouteError
      title="Invalid authorization request"
      description="The application could not be found. Return to the application and try signing in again."
      action="home"
    />
  ),
});

function AccessDeniedPage() {
  const client = Route.useLoaderData();
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <AccessDenied applicationName={client.name} accountEmail={client.accountEmail} />
      </div>
    </div>
  );
}
