import { createFileRoute, notFound, stripSearchParams } from "@tanstack/react-router";

import { ApplicationAccess, ApplicationAccessNotFound } from "@/components/application-access";
import { PageSkeleton } from "@/components/page-skeleton";
import { getApplicationAccess } from "@/lib/oauth-server";
import { privatePageHead } from "@/lib/page-metadata";
import { normalizePageNumber } from "@/lib/pagination";

export const Route = createFileRoute("/_account/admin/clients/$clientId/access")({
  staticData: { title: "Access" },
  head: () => privatePageHead("Application access"),
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  validateSearch: (search: Record<string, unknown>) => ({ page: normalizePageNumber(search.page) }),
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const access = await getApplicationAccess({
      data: { clientId: params.clientId, page: deps.page },
    });
    if (!access) throw notFound();
    return access;
  },
  pendingComponent: PageSkeleton,
  component: ApplicationAccessPage,
  notFoundComponent: ApplicationAccessNotFound,
});

function ApplicationAccessPage() {
  return <ApplicationAccess {...Route.useLoaderData()} />;
}
