import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";

import { LocalDateTime } from "@/components/local-date-time";
import { BanBadge, EmailVerificationBadge, RoleBadge } from "@/components/account-badges";
import { DataTable, type DataTableColumnDef } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
import { PageNavigation } from "@/components/page-navigation";
import { ClearFiltersButton, FilterSelect, SearchForm } from "@/components/list-filters";
import { Page } from "@/components/page";
import { RichMessage } from "@/components/rich-message";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import type {
  AccountListItem,
  AccountListResult,
  AccountListSearch,
  AccountSortField,
} from "@/lib/admin-accounts";
import { formatBanReason } from "@/lib/admin-security";
import { getInitials } from "@/lib/auth-policy";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages";

const accountsRoute = getRouteApi("/_account/admin/accounts/");

const sortColumnIds: Record<AccountSortField, string> = {
  name: "account",
  email: "account",
  createdAt: "createdAt",
};

function SortHeader({ field, label }: { field: AccountSortField; label: string }) {
  const search = accountsRoute.useSearch();
  const navigate = accountsRoute.useNavigate();
  const active = search.sort === field;
  const Icon = active && search.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <Button
      variant="ghost"
      size="xs"
      className="-ml-2"
      onClick={() =>
        navigate({
          search: {
            ...search,
            sort: field,
            direction: active && search.direction === "asc" ? "desc" : "asc",
            page: 1,
          },
        })
      }
    >
      {label}
      <Icon className={cn(!active && "opacity-35")} />
    </Button>
  );
}

function AccountIdentity({ account }: { account: AccountListItem }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar>
        {account.image && <AvatarImage src={account.image} alt="" />}
        <AvatarFallback>{getInitials(account.name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <div className="truncate font-medium">{account.name}</div>
        <div className="truncate text-muted-foreground">{account.email}</div>
      </div>
    </div>
  );
}

/** Only states that need attention get a badge; an ordinary account shows none. */
function AccountStatus({ account }: { account: AccountListItem }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {account.role === "administrator" && <RoleBadge role={account.role} />}
      {!account.emailVerified && <EmailVerificationBadge emailVerified={false} />}
      {account.banState !== "none" && <BanBadge banState={account.banState} />}
      {account.banState === "active" && (
        <span className="text-xs text-muted-foreground">
          {account.banReason && formatBanReason(account.banReason)}
          {account.banExpires && (
            <>
              {account.banReason && " · "}
              <RichMessage
                parts={m.ban_until.parts()}
                tags={{ date: () => <LocalDateTime value={account.banExpires!} /> }}
              />
            </>
          )}
        </span>
      )}
    </div>
  );
}

// Declared once so header and cell components keep their identity, and focus, across navigations.
const columns: DataTableColumnDef<AccountListItem>[] = [
  {
    id: "account",
    header: () => (
      <div className="flex gap-3">
        <SortHeader field="name" label={m.field_name()} />
        <SortHeader field="email" label={m.field_email()} />
      </div>
    ),
    cell: ({ row }) => <AccountIdentity account={row.original} />,
  },
  {
    id: "status",
    header: () => m.column_status(),
    cell: ({ row }) => <AccountStatus account={row.original} />,
  },
  {
    accessorKey: "createdAt",
    header: () => <SortHeader field="createdAt" label={m.column_created()} />,
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground tabular-nums">
        <LocalDateTime value={row.original.createdAt} />
      </span>
    ),
  },
  {
    id: "actions",
    header: "",
    cell: ({ row }) => (
      <Link
        to="/admin/accounts/$accountId"
        params={{ accountId: row.original.accountId }}
        aria-label={m.list_view({ name: row.original.name })}
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon-sm" }),
          "text-muted-foreground",
        )}
      >
        <ChevronRight />
      </Link>
    ),
  },
];

export function Accounts({
  result,
  search,
}: {
  result: AccountListResult;
  search: AccountListSearch;
}) {
  const navigate = accountsRoute.useNavigate();
  const updateSearch = (change: Partial<AccountListSearch>) =>
    navigate({ search: { ...search, ...change, page: change.page ?? 1 } });
  const clearFilters = () =>
    navigate({ search: { q: "", sort: search.sort, direction: search.direction, page: 1 } });

  return (
    <Page>
      <PageHeader
        title={m.nav_accounts()}
        description={m.accounts_total({ count: result.total })}
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchForm
          label={m.accounts_search()}
          value={search.q}
          onSearch={(q) => updateSearch({ q })}
        />
        <div className="flex gap-2">
          <FilterSelect
            label={m.filter_role()}
            allLabel={m.filter_role_all()}
            options={{ standard: m.role_standard(), administrator: m.role_administrator() }}
            value={search.role}
            onChange={(role) => updateSearch({ role })}
          />
          <FilterSelect
            label={m.filter_ban()}
            allLabel={m.filter_ban_all()}
            options={{ active: m.ban_active(), expired: m.ban_expired(), none: m.ban_none() }}
            value={search.ban}
            onChange={(ban) => updateSearch({ ban })}
          />
          {(search.q || search.role || search.ban) && <ClearFiltersButton onClick={clearFilters} />}
        </div>
      </div>

      <DataTable
        data={result.accounts}
        getRowId={(account) => account.accountId}
        sorted={{ columnId: sortColumnIds[search.sort], direction: search.direction }}
        columns={columns}
        renderListItem={(account) => (
          <Link
            to="/admin/accounts/$accountId"
            params={{ accountId: account.accountId }}
            className="flex items-center gap-3 px-4 py-3 text-sm outline-none focus-visible:bg-muted"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <AccountIdentity account={account} />
              <div className="pl-11 empty:hidden has-[>div:empty]:hidden">
                <AccountStatus account={account} />
              </div>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        )}
        emptyMessage={m.accounts_empty()}
        emptyDescription={m.accounts_empty_description()}
      />

      <PageNavigation
        page={result.page}
        totalPages={result.totalPages}
        linkTo={(page) => ({ to: "/admin/accounts", search: { ...search, page } })}
      />
    </Page>
  );
}
