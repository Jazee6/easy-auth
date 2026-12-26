import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { CircleAlertIcon, FileQuestion, Plus, UserSearch } from "lucide-react";
import * as v from "valibot";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { DataTable, type DataTableColumnDef } from "@/components/data-table";
import { LocalDateTime } from "@/components/local-date-time";
import { Page, PageSection } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { PageNavigation } from "@/components/page-navigation";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/responsive-dialog";
import { Alert, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "@/components/ui/toast";
import { getInitials } from "@/lib/auth-policy";
import {
  ACCESS_CANDIDATE_LIMIT,
  type ApplicationAccessAccount,
  type ApplicationAccessCandidate,
  type ApplicationAccessEntry,
  type ApplicationAccessList,
  type ApplicationAccessMode,
} from "@/lib/oauth-access";
import { getOAuthManagementActionError } from "@/lib/oauth-policy";
import {
  addApplicationAccess,
  removeApplicationAccess,
  searchApplicationAccessCandidates,
  setApplicationAccessMode,
} from "@/lib/oauth-server";
import { m } from "@/paraglide/messages";

interface AccessClient {
  clientId: string;
  name: string | null;
  accessMode: ApplicationAccessMode;
}

const accessModeOptions = [
  {
    value: "all",
    title: m.client_access_all,
    description: m.access_mode_all_description,
  },
  {
    value: "restricted",
    title: m.client_access_restricted,
    description: m.access_mode_restricted_description,
  },
] as const satisfies {
  value: ApplicationAccessMode;
  title: () => string;
  description: () => string;
}[];

function getClientName(client: AccessClient): string {
  return client.name || m.client_unnamed();
}

function AccountAvatar({ account }: { account: ApplicationAccessAccount }) {
  return (
    <Avatar>
      {account.image && <AvatarImage src={account.image} alt="" />}
      <AvatarFallback>{getInitials(account.name)}</AvatarFallback>
    </Avatar>
  );
}

function AccountIdentity({ account }: { account: ApplicationAccessAccount }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <AccountAvatar account={account} />
      <div className="min-w-0">
        <div className="truncate font-medium">{account.name}</div>
        <div className="truncate text-muted-foreground">{account.email}</div>
      </div>
    </div>
  );
}

function getRestrictionEffect(accountsLosingAccess: number): string {
  return accountsLosingAccess === 0
    ? m.access_restrict_description()
    : m.access_restrict_count({ count: accountsLosingAccess });
}

function AccessModeSelector({
  client,
  accountsLosingAccess,
}: {
  client: AccessClient;
  accountsLosingAccess: number;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<ApplicationAccessMode>(client.accessMode);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isRestricting = target === "restricted";

  const confirm = async () => {
    setPending(true);
    setError(null);
    try {
      await setApplicationAccessMode({ data: { clientId: client.clientId, accessMode: target } });
      await router.invalidate();
      setOpen(false);
      toast.add({
        title: isRestricting ? m.client_activity_restricted() : m.client_activity_opened(),
        description: isRestricting
          ? m.client_activity_restricted_summary()
          : m.client_activity_opened_summary(),
        type: "success",
      });
    } catch (cause) {
      setError(getOAuthManagementActionError("access", cause));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <FieldSet>
        <FieldLegend>{m.access_mode_title()}</FieldLegend>
        <RadioGroup
          className="sm:grid-cols-2"
          value={client.accessMode}
          onValueChange={(value) => {
            const option = accessModeOptions.find((item) => item.value === value);
            if (!option || option.value === client.accessMode) return;
            setTarget(option.value);
            setOpen(true);
          }}
        >
          {accessModeOptions.map((option) => (
            <FieldLabel key={option.value} htmlFor={`access-mode-${option.value}`}>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldTitle>{option.title()}</FieldTitle>
                  <FieldDescription>{option.description()}</FieldDescription>
                </FieldContent>
                <RadioGroupItem value={option.value} id={`access-mode-${option.value}`} />
              </Field>
            </FieldLabel>
          ))}
        </RadioGroup>
      </FieldSet>

      <AlertDialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!pending) setOpen(nextOpen);
        }}
        onOpenChangeComplete={(nextOpen) => {
          if (!nextOpen) setError(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isRestricting
                ? m.access_restrict_title({ name: getClientName(client) })
                : m.access_open_title({ name: getClientName(client) })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isRestricting
                ? getRestrictionEffect(accountsLosingAccess)
                : m.access_open_description()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>{error}</AlertTitle>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{m.action_cancel()}</AlertDialogCancel>
            <AlertDialogAction
              variant={isRestricting ? "destructive" : "default"}
              loading={pending}
              disabled={pending}
              onClick={() => void confirm()}
            >
              {isRestricting ? m.access_restrict_submit() : m.access_open_submit()}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const candidateSearchSchema = v.object({
  query: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(() => m.access_search_required()),
    v.maxLength(200, () => m.access_search_too_long()),
  ),
});

function AddAccountDialog({ client }: { client: AccessClient }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [candidates, setCandidates] = useState<ApplicationAccessCandidate[] | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: { query: "" },
    validators: { onSubmit: candidateSearchSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        setCandidates(
          await searchApplicationAccessCandidates({
            data: { clientId: client.clientId, query: value.query },
          }),
        );
      } catch {
        setError(m.access_search_failed());
      }
    },
  });

  const add = async (account: ApplicationAccessCandidate) => {
    setAddingId(account.accountId);
    setError(null);
    try {
      await addApplicationAccess({
        data: { clientId: client.clientId, accountId: account.accountId },
      });
      setCandidates(
        (current) =>
          current?.map((item) =>
            item.accountId === account.accountId ? { ...item, isListed: true } : item,
          ) ?? null,
      );
      await router.invalidate();
    } catch (cause) {
      setError(getOAuthManagementActionError("access", cause));
    } finally {
      setAddingId(null);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={setOpen}
      onOpenChangeComplete={(nextOpen) => {
        if (nextOpen) return;
        form.reset();
        setCandidates(null);
        setError(null);
      }}
    >
      <ResponsiveDialogTrigger render={<Button />}>
        <Plus />
        {m.access_add()}
      </ResponsiveDialogTrigger>
      <ResponsiveDialogContent className="sm:max-w-md">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{m.access_add()}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>{m.access_add_description()}</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <form.Field name="query">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                <FieldLabel htmlFor="access-account-search">{m.access_search_label()}</FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="access-account-search"
                    name={field.name}
                    type="search"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    aria-invalid={field.state.meta.errors.length > 0}
                  />
                  <form.Subscribe selector={(state) => state.isSubmitting}>
                    {(isSubmitting) => (
                      <Button
                        type="submit"
                        variant="outline"
                        loading={isSubmitting}
                        disabled={isSubmitting}
                      >
                        {m.access_search()}
                      </Button>
                    )}
                  </form.Subscribe>
                </div>
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
        </form>
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{error}</AlertTitle>
          </Alert>
        )}
        {candidates?.length === 0 && (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UserSearch />
              </EmptyMedia>
              <EmptyTitle>{m.accounts_empty()}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
        {candidates && candidates.length > 0 && (
          <div className="flex flex-col gap-2">
            <ItemGroup>
              {candidates.map((account) => (
                <Item key={account.accountId} role="listitem" variant="outline" size="sm">
                  <ItemMedia>
                    <AccountAvatar account={account} />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle>{account.name}</ItemTitle>
                    <ItemDescription className="break-all">{account.email}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={
                        account.isListed
                          ? m.access_added_label({ name: account.name })
                          : m.access_add_label({ name: account.name })
                      }
                      loading={addingId === account.accountId}
                      disabled={account.isListed || addingId !== null}
                      onClick={() => void add(account)}
                    >
                      {account.isListed ? m.access_added() : m.access_add_short()}
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
            {candidates.length === ACCESS_CANDIDATE_LIMIT && (
              <p className="text-sm text-muted-foreground">
                {m.access_search_limit({ count: ACCESS_CANDIDATE_LIMIT })}
              </p>
            )}
          </div>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function RemoveAccountAction({
  client,
  account,
}: {
  client: AccessClient;
  account: ApplicationAccessEntry;
}) {
  const router = useRouter();
  return (
    <ConfirmActionDialog
      trigger={
        <Button
          variant="outline"
          size="sm"
          aria-label={m.access_remove_label({ name: account.name })}
        >
          {m.access_remove()}
        </Button>
      }
      title={m.access_remove_title({ name: account.name })}
      description={
        client.accessMode === "restricted"
          ? m.access_remove_restricted({ email: account.email, application: getClientName(client) })
          : m.access_remove_open({ email: account.email, application: getClientName(client) })
      }
      confirmLabel={m.access_remove_submit()}
      getErrorMessage={(cause) => getOAuthManagementActionError("access", cause)}
      onConfirm={async () => {
        await removeApplicationAccess({
          data: { clientId: client.clientId, accountId: account.accountId },
        });
        void router.invalidate();
      }}
    />
  );
}

export function ApplicationAccessNotFound() {
  return (
    <Empty className="min-h-[50vh] border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileQuestion />
        </EmptyMedia>
        <EmptyTitle>{m.access_missing_title()}</EmptyTitle>
        <EmptyDescription>{m.access_missing_description()}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link to="/admin/clients" className={buttonVariants({ variant: "outline" })}>
          {m.access_missing_back()}
        </Link>
      </EmptyContent>
    </Empty>
  );
}

export function ApplicationAccess({
  client,
  accessList,
  accountsLosingAccess,
}: {
  client: AccessClient;
  accessList: ApplicationAccessList;
  accountsLosingAccess: number;
}) {
  const columns: DataTableColumnDef<ApplicationAccessEntry>[] = [
    {
      accessorKey: "name",
      header: () => m.column_account(),
      cell: ({ row }) => <AccountIdentity account={row.original} />,
    },
    {
      accessorKey: "addedAt",
      header: () => m.column_added(),
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted-foreground">
          <LocalDateTime value={row.original.addedAt} />
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <div className="flex justify-end">
          <RemoveAccountAction client={client} account={row.original} />
        </div>
      ),
    },
  ];

  return (
    <Page>
      <div className="flex flex-col gap-4">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to="/admin/clients" />}>
                {m.nav_clients()}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{getClientName(client)}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <PageHeader title={m.access_page_title()} />
      </div>

      <AccessModeSelector client={client} accountsLosingAccess={accountsLosingAccess} />

      <PageSection
        title={m.access_list_title()}
        description={client.accessMode === "all" && m.access_list_inactive()}
        actions={<AddAccountDialog client={client} />}
      >
        <DataTable
          data={accessList.entries}
          columns={columns}
          getRowId={(account) => account.accountId}
          renderListItem={(account) => (
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <AccountIdentity account={account} />
              <RemoveAccountAction client={client} account={account} />
            </div>
          )}
          emptyMessage={m.access_list_empty()}
          emptyDescription={
            client.accessMode === "restricted" ? m.access_list_empty_restricted() : undefined
          }
        />
        <PageNavigation
          page={accessList.page}
          totalPages={accessList.totalPages}
          linkTo={(page) => ({
            to: "/admin/clients/$clientId/access",
            params: { clientId: client.clientId },
            search: { page },
          })}
        />
      </PageSection>
    </Page>
  );
}
