import { Ban, History, MailCheck, MailQuestion, ShieldCheck, ShieldOff, User } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { m } from "@/paraglide/messages";
import type { AccountBanState, AccountRoleFilter } from "@/lib/admin-accounts";

export function RoleBadge({ role }: { role: AccountRoleFilter }) {
  return role === "administrator" ? (
    <Badge variant="secondary">
      <ShieldCheck aria-hidden="true" />
      {m.role_administrator()}
    </Badge>
  ) : (
    <Badge variant="secondary">
      <User aria-hidden="true" />
      {m.role_standard()}
    </Badge>
  );
}

export function EmailVerificationBadge({ emailVerified }: { emailVerified: boolean }) {
  return emailVerified ? (
    <Badge variant="secondary">
      <MailCheck aria-hidden="true" />
      {m.email_verified()}
    </Badge>
  ) : (
    <Badge variant="outline">
      <MailQuestion aria-hidden="true" />
      {m.email_unverified()}
    </Badge>
  );
}

export function BanBadge({ banState }: { banState: AccountBanState }) {
  if (banState === "none")
    return (
      <Badge variant="outline">
        <ShieldCheck aria-hidden="true" />
        {m.ban_none()}
      </Badge>
    );
  if (banState === "active")
    return (
      <Badge variant="destructive">
        <Ban aria-hidden="true" />
        {m.ban_active()}
      </Badge>
    );
  return (
    <Badge variant="secondary">
      <History aria-hidden="true" />
      {m.ban_expired()}
    </Badge>
  );
}

export function TwoFactorBadge({ enabled }: { enabled: boolean }) {
  return enabled ? (
    <Badge variant="secondary">
      <ShieldCheck aria-hidden="true" />
      {m.two_factor_enabled()}
    </Badge>
  ) : (
    <Badge variant="outline">
      <ShieldOff aria-hidden="true" />
      {m.two_factor_disabled()}
    </Badge>
  );
}
