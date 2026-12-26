import { createFileRoute } from "@tanstack/react-router";

import { AccountSecurity } from "@/components/account-security";
import { PageSkeleton } from "@/components/page-skeleton";
import {
  fetchAccountSessions,
  fetchAccountSignInMethods,
  fetchTwoFactorStatus,
} from "@/lib/auth-server";
import { privatePageHead } from "@/lib/page-metadata";
import { parseSecuritySearch } from "@/lib/security-search";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_account/security")({
  validateSearch: parseSecuritySearch,
  staticData: { title: m.nav_security },
  head: () => privatePageHead(m.nav_security()),
  loader: async () => {
    const [methods, twoFactorStatus, sessions] = await Promise.all([
      fetchAccountSignInMethods(),
      fetchTwoFactorStatus(),
      fetchAccountSessions(),
    ]);
    return { methods, twoFactorStatus, sessions };
  },
  pendingComponent: PageSkeleton,
  component: SecurityPage,
});

function SecurityPage() {
  const { methods, twoFactorStatus, sessions } = Route.useLoaderData();
  const { session } = Route.useRouteContext();

  return (
    <AccountSecurity
      user={session.user}
      methods={methods}
      twoFactorStatus={twoFactorStatus}
      sessions={sessions}
      outcome={Route.useSearch()}
    />
  );
}
