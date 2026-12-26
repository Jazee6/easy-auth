import { createFileRoute } from "@tanstack/react-router";

import { PageSkeleton } from "@/components/page-skeleton";
import { AuthorizedApplications } from "@/components/authorized-applications";
import { listApplicationAuthorizations } from "@/lib/oauth-server";
import { privatePageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_account/applications")({
  staticData: { title: m.nav_applications },
  head: () => privatePageHead(m.nav_applications()),
  loader: () => listApplicationAuthorizations(),
  pendingComponent: PageSkeleton,
  component: ApplicationsPage,
});

function ApplicationsPage() {
  const applications = Route.useLoaderData();
  return <AuthorizedApplications applications={applications} />;
}
