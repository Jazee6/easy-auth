import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { PageSkeleton } from "@/components/page-skeleton";
import { SecurityActivity } from "@/components/security-activity";
import { normalizeSecurityActivitySearch } from "@/lib/admin-security";
import { listSecurityActivity } from "@/lib/admin-server";
import { privatePageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_account/admin/security-activity/")({
  staticData: { title: m.activity_security },
  head: () => privatePageHead(m.activity_security()),
  search: {
    middlewares: [stripSearchParams({ q: "", page: 1 })],
  },
  validateSearch: normalizeSecurityActivitySearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listSecurityActivity({ data: deps }),
  pendingComponent: PageSkeleton,
  component: SecurityActivityPage,
});

function SecurityActivityPage() {
  const result = Route.useLoaderData();
  const search = Route.useSearch();
  return <SecurityActivity result={result} search={search} />;
}
