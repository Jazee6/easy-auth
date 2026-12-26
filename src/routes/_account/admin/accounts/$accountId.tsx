import { createFileRoute, notFound } from "@tanstack/react-router";

import { PageSkeleton } from "@/components/page-skeleton";
import { AccountDetail, AccountNotFound } from "@/components/account-detail";
import { getAccount } from "@/lib/admin-server";
import { privatePageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_account/admin/accounts/$accountId")({
  staticData: { title: m.account_page_title },
  head: () => privatePageHead(m.account_page_title()),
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
