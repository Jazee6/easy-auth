import { createFileRoute } from "@tanstack/react-router";

import { PageSkeleton } from "@/components/page-skeleton";
import { OAuthClients } from "@/components/oauth-clients";
import { listOAuthClients } from "@/lib/oauth-server";
import { privatePageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_account/admin/clients/")({
  staticData: { title: m.nav_clients },
  head: () => privatePageHead(m.nav_clients()),
  loader: () => listOAuthClients(),
  pendingComponent: PageSkeleton,
  component: ClientsPage,
});

function ClientsPage() {
  const clients = Route.useLoaderData();
  return <OAuthClients clients={clients} />;
}
