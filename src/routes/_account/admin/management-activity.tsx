import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { PageSkeleton } from "@/components/page-skeleton";
import { ManagementActivity } from "@/components/management-activity";
import { listManagementActivity } from "@/lib/oauth-server";
import { privatePageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";
import { normalizePageNumber } from "@/lib/pagination";

export const Route = createFileRoute("/_account/admin/management-activity")({
  staticData: { title: m.activity_management },
  head: () => privatePageHead(m.activity_management()),
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  validateSearch: (search: Record<string, unknown>) => ({ page: normalizePageNumber(search.page) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listManagementActivity({ data: deps }),
  pendingComponent: PageSkeleton,
  component: ManagementActivityPage,
});

function ManagementActivityPage() {
  return <ManagementActivity result={Route.useLoaderData()} />;
}
