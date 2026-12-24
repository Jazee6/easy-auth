import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { CircleAlertIcon, FileQuestion, Plus, UserSearch } from "lucide-react";
import * as v from "valibot";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { DataTable, type DataTableColumnDef } from "@/components/data-table";
import { LocalDateTime } from "@/components/local-date-time";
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

interface AccessClient {
  clientId: string;
  name: string | null;
  accessMode: ApplicationAccessMode;
}

const accessModeOptions = [
  {
    value: "all",
    title: "All accounts",
    description: "Any account in this instance can use the application.",
  },
  {
    value: "restricted",
    title: "Listed accounts",
    description: "Only accounts on the access list can use it. Administrators are not exempt.",
  },
] as const satisfies { value: ApplicationAccessMode; title: string; description: string }[];

function getClientName(client: AccessClient): string {
  return client.name || "Unnamed application";
}

function AccountAvatar({ account }: { account: ApplicationAccessAccount }) {
  return (
    <Avatar>
      {account.image && <AvatarImage src={account.image} alt="" />}
      <AvatarFallback>{getInitials(account.name)}</AvatarFallback>
    </Avatar>
  );
}

function getRestrictionEffect(accountsLosingAccess: number): string {
  if (accountsLosingAccess === 0) {
    return "Accounts that are not on the access list can no longer sign in to it.";
  }
  const accounts =
    accountsLosingAccess === 1 ? "1 account is" : `${accountsLosingAccess} accounts are`;
  return `${accounts} signed in to it but not on the access list. Their tokens stop working immediately.`;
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
        title: isRestricting ? "Access restricted" : "Access opened",
        description: isRestricting
          ? "Only accounts on the access list can use this application."
          : "Every account can use this application.",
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
        <FieldLegend>Who can use this application</FieldLegend>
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
                  <FieldTitle>{option.title}</FieldTitle>
                  <FieldDescription>{option.description}</FieldDescription>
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
                ? `Restrict ${getClientName(client)} to listed accounts?`
                : `Open ${getClientName(client)} to all accounts?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isRestricting
                ? getRestrictionEffect(accountsLosingAccess)
                : "Any account in this instance will be able to use it. The access list is kept."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>{error}</AlertTitle>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={isRestricting ? "destructive" : "default"}
              loading={pending}
              disabled={pending}
              onClick={() => void confirm()}
            >
              {isRestricting ? "Restrict access" : "Open access"}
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
    v.nonEmpty("Enter a name or login email"),
    v.maxLength(200, "Use at most 200 characters"),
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
        setError("Unable to search accounts. Try again.");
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
        Add account
      </ResponsiveDialogTrigger>
      <ResponsiveDialogContent className="sm:max-w-md">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Add account</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            The person needs an account in this instance first.
          </ResponsiveDialogDescription>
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
                <FieldLabel htmlFor="access-account-search">Name or login email</FieldLabel>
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
                        Search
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
              <EmptyTitle>No accounts found.</EmptyTitle>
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
                        account.isListed ? `${account.name} is added` : `Add ${account.name}`
                      }
                      loading={addingId === account.accountId}
                      disabled={account.isListed || addingId !== null}
                      onClick={() => void add(account)}
                    >
                      {account.isListed ? "Added" : "Add"}
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
            {candidates.length === ACCESS_CANDIDATE_LIMIT && (
              <p className="text-sm text-muted-foreground">
                Showing the first {ACCESS_CANDIDATE_LIMIT} matches. Search more precisely to see
                others.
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
        <Button variant="outline" size="sm" aria-label={`Remove ${account.name}`}>
          Remove
        </Button>
      }
      title={`Remove ${account.name}?`}
      description={
        client.accessMode === "restricted"
          ? `${account.email} can no longer use ${getClientName(client)}, and its tokens stop working immediately.`
          : `${account.email} can still use ${getClientName(client)} while it is open to all accounts.`
      }
      confirmLabel="Remove account"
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
        <EmptyTitle>Client not found</EmptyTitle>
        <EmptyDescription>
          This client does not exist or was created by another administrator.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link to="/admin/clients" className={buttonVariants({ variant: "outline" })}>
          Back to Clients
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
      header: "Account",
      cell: ({ row }) => (
        <div className="flex min-w-44 items-center gap-3">
          <AccountAvatar account={row.original} />
          <div className="font-medium">{row.original.name}</div>
        </div>
      ),
    },
    {
      accessorKey: "email",
      header: "Login email",
      cell: ({ row }) => <span className="whitespace-nowrap">{row.original.email}</span>,
    },
    {
      accessorKey: "addedAt",
      header: "Added",
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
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
    <div className="w-full max-w-7xl flex flex-col gap-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link to="/admin/clients" />}>Clients</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{getClientName(client)}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <PageHeader title="Access" />

      <AccessModeSelector client={client} accountsLosingAccess={accountsLosingAccess} />

      <section className="flex flex-col gap-4" aria-labelledby="access-list-title">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="access-list-title" className="text-lg font-semibold tracking-tight">
              Access list
            </h2>
            {client.accessMode === "all" && (
              <p className="text-sm text-muted-foreground">
                Not in effect while the application is open to all accounts.
              </p>
            )}
          </div>
          <AddAccountDialog client={client} />
        </div>
        <DataTable
          data={accessList.entries}
          columns={columns}
          getRowId={(account) => account.accountId}
          emptyMessage="No accounts on the access list."
          emptyDescription={
            client.accessMode === "restricted" ? "No one can use this application." : undefined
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
      </section>
    </div>
  );
}
