import { AccountOwnedSessions } from "@/components/account-owned-sessions";
import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { SignInMethods } from "@/components/sign-in-methods";
import { TwoFactorSettings } from "@/components/two-factor-settings";
import type { SelfServiceAccountSession } from "@/lib/admin-sessions";
import type { PasskeyItem, SignInMethodAccount } from "@/lib/auth-policy";
import type { SecuritySearch } from "@/lib/security-search";
import type { TwoFactorAccountStatus } from "@/lib/two-factor-management";
import { m } from "@/paraglide/messages";

export function AccountSecurity({
  user,
  methods,
  twoFactorStatus,
  sessions,
  outcome,
}: {
  user: { id: string; email: string };
  methods: { accounts: SignInMethodAccount[]; passkeys?: PasskeyItem[] };
  twoFactorStatus: TwoFactorAccountStatus;
  sessions: SelfServiceAccountSession[];
  outcome: SecuritySearch;
}) {
  return (
    <Page>
      <PageHeader title={m.nav_security()} />
      <SignInMethods
        user={user}
        accounts={methods.accounts}
        passkeys={methods.passkeys}
        outcome={outcome}
      />
      <TwoFactorSettings status={twoFactorStatus} email={user.email} />
      <AccountOwnedSessions sessions={sessions} />
    </Page>
  );
}
