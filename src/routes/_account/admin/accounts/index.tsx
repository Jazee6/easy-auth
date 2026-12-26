import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { PageSkeleton } from "@/components/page-skeleton";
import { Accounts } from "@/components/accounts";
import { normalizeAccountListSearch } from "@/lib/admin-accounts";
import { listAccounts } from "@/lib/admin-server";
import { privatePageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_account/admin/accounts/")({
  staticData: { title: m.nav_accounts },
  head: () => privatePageHead(m.nav_accounts()),
  search: {
    middlewares: [stripSearchParams({ q: "", sort: "createdAt", direction: "desc", page: 1 })],
  },
  validateSearch: normalizeAccountListSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listAccounts({ data: deps }),
  pendingComponent: PageSkeleton,
  component: AccountsPage,
});

function AccountsPage() {
  const result = Route.useLoaderData();
  const search = Route.useSearch();
  return <Accounts result={result} search={search} />;
}
