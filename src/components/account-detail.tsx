import { Link } from "@tanstack/react-router";
import { FileQuestion } from "lucide-react";

import { LocalDateTime } from "@/components/local-date-time";
import { AccountSessions } from "@/components/account-sessions";
import { BanBadge } from "@/components/account-badges";
import { BanAccountAction } from "@/components/ban-account-action";
import { CopyButton } from "@/components/copy-button";
import { Page, PageSection } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { SecurityActivityTable } from "@/components/security-activity-table";
import { UnbanAccountAction } from "@/components/unban-account-action";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { AccountDetail as AccountDetailData } from "@/lib/admin-accounts";
import { formatBanReason, type SecurityActivityItem } from "@/lib/admin-security";
import type { SafeAccountSession } from "@/lib/admin-sessions";
import { getInitials } from "@/lib/auth-policy";
import { m } from "@/paraglide/messages";

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

const accountListSearch = { q: "", sort: "createdAt", direction: "desc", page: 1 } as const;

export function AccountNotFound() {
  return (
    <Empty className="min-h-[50vh] border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileQuestion />
        </EmptyMedia>
        <EmptyTitle>{m.account_missing_title()}</EmptyTitle>
        <EmptyDescription>{m.account_missing_description()}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link
          to="/admin/accounts"
          search={accountListSearch}
          className={buttonVariants({ variant: "outline" })}
        >
          {m.account_missing_back()}
        </Link>
      </EmptyContent>
    </Empty>
  );
}

export function AccountDetail({
  account,
  securityActivity,
  sessions,
}: {
  account: AccountDetailData;
  securityActivity: SecurityActivityItem[];
  sessions: SafeAccountSession[];
}) {
  const isStandard = account.role === "standard";
  const target = {
    accountId: account.accountId,
    accountName: account.name,
    accountEmail: account.email,
  };

  return (
    <Page>
      <div className="flex flex-col gap-4">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to="/admin/accounts" search={accountListSearch} />}>
                {m.nav_accounts()}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{account.name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <PageHeader
          title={
            <span className="flex items-center gap-3">
              <Avatar size="lg">
                {account.image && <AvatarImage src={account.image} alt="" />}
                <AvatarFallback>{getInitials(account.name)}</AvatarFallback>
              </Avatar>
              {account.name}
            </span>
          }
          description={isStandard ? undefined : m.account_admin_note()}
          actions={
            isStandard && (
              <>
                {account.banState !== "none" && <UnbanAccountAction {...target} />}
                <BanAccountAction {...target} retry={account.banState === "active"} />
              </>
            )
          }
        />
      </div>

      <Card>
        <CardContent>
          <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Detail label={m.field_email()}>
              <span className="break-all">{account.email}</span>
            </Detail>
            <Detail label={m.account_email()}>
              {account.emailVerified ? m.account_verified() : m.account_unverified()}
            </Detail>
            <Detail label={m.two_factor_section()}>
              {account.twoFactorEnabled ? m.two_factor_enabled() : m.two_factor_disabled()}
            </Detail>
            <Detail label={m.account_role()}>
              {isStandard ? m.role_standard() : m.role_administrator()}
            </Detail>
            <Detail label={m.column_created()}>
              <LocalDateTime value={account.createdAt} />
            </Detail>
            <Detail label={m.account_updated()}>
              <LocalDateTime value={account.updatedAt} />
            </Detail>
            <Detail label={m.account_ban()}>
              <BanBadge banState={account.banState} />
            </Detail>
            {account.banReason && (
              <Detail label={m.account_ban_reason()}>{formatBanReason(account.banReason)}</Detail>
            )}
            {account.banExpires && (
              <Detail label={m.account_ban_expires()}>
                <LocalDateTime value={account.banExpires} />
              </Detail>
            )}
            <Detail label={m.account_id()}>
              <span className="flex items-center gap-1">
                <code className="break-all">{account.accountId}</code>
                <CopyButton value={account.accountId} label={m.account_id()} />
              </span>
            </Detail>
          </dl>
        </CardContent>
      </Card>

      {isStandard && (
        <>
          <AccountSessions
            accountId={account.accountId}
            accountName={account.name}
            sessions={sessions}
          />
          <PageSection title={m.activity_security()}>
            <SecurityActivityTable activity={securityActivity} />
          </PageSection>
        </>
      )}
    </Page>
  );
}
