import { createFileRoute, notFound } from "@tanstack/react-router";

import { PageSkeleton } from "@/components/page-skeleton";
import { AccountDetail, AccountNotFound } from "@/components/account-detail";
import { getAccount } from "@/lib/admin-server";
import { privatePageHead } from "@/lib/page-metadata";

export const Route = createFileRoute("/_account/admin/accounts/$accountId")({
  staticData: { title: "Account" },
  head: () => privatePageHead("Account details"),
  loader: async ({ params }) => {
    const detail = await getAccount({ data: { accountId: params.accountId } });
    if (!detail) throw notFound();
    return detail;
  },
  pendingComponent: PageSkeleton,
  component: AccountDetailPage,
  notFoundComponent: AccountNotFound,
});

function AccountDetailPage() {
  const { account, securityActivity, sessions } = Route.useLoaderData();
  return (
    <AccountDetail account={account} securityActivity={securityActivity} sessions={sessions} />
  );
}
