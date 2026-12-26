import { Link } from "@tanstack/react-router";

import { DataTable, type DataTableColumnDef } from "@/components/data-table";
import { OAuthClientActions } from "@/components/oauth-client-actions";
import { OAuthClientDialog } from "@/components/oauth-client-dialog";
import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import type { ApplicationAccessMode } from "@/lib/oauth-access";
import { getClientPreset, getClientPresetLabel } from "@/lib/oauth-policy";
import { m } from "@/paraglide/messages";

export interface OAuthClientListItem {
  clientId: string;
  name: string | null;
  applicationType: string | null;
  tokenEndpointAuthMethod: string | null;
  redirectUris: string[];
  postLogoutRedirectUris: string[];
  signOutNotificationUrl: string | null;
  disabled: boolean | null;
  accessMode: ApplicationAccessMode;
  createdAt: Date | null;
  updatedAt: Date | null;
}

function ClientIdentity({ client }: { client: OAuthClientListItem }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2 font-medium">
        {client.name || m.client_unnamed()}
        {client.disabled && <Badge variant="outline">{m.client_disabled()}</Badge>}
      </div>
      <div className="font-mono text-xs break-all text-muted-foreground">{client.clientId}</div>
    </div>
  );
}

function getTypeLabel(client: OAuthClientListItem): string {
  return getClientPresetLabel(
    getClientPreset(client.applicationType, client.tokenEndpointAuthMethod === "none"),
  );
}

function AccessLink({ client }: { client: OAuthClientListItem }) {
  return (
    <Link
      to="/admin/clients/$clientId/access"
      params={{ clientId: client.clientId }}
      search={{ page: 1 }}
      className="whitespace-nowrap underline-offset-4 hover:underline focus-visible:underline"
    >
      {client.accessMode === "restricted" ? m.client_access_restricted() : m.client_access_all()}
    </Link>
  );
}

const columns: DataTableColumnDef<OAuthClientListItem>[] = [
  {
    accessorKey: "name",
    header: () => m.column_application(),
    cell: ({ row }) => <ClientIdentity client={row.original} />,
  },
  {
    id: "type",
    header: () => m.column_type(),
    cell: ({ row }) => <span className="whitespace-nowrap">{getTypeLabel(row.original)}</span>,
  },
  {
    id: "access",
    header: () => m.column_access(),
    cell: ({ row }) => <AccessLink client={row.original} />,
  },
  {
    id: "actions",
    header: "",
    cell: ({ row }) => (
      <div className="flex justify-end">
        <OAuthClientActions client={row.original} />
      </div>
    ),
  },
];

export function OAuthClients({ clients }: { clients: OAuthClientListItem[] }) {
  return (
    <Page>
      <PageHeader
        title={m.nav_clients()}
        description={m.clients_description()}
        actions={<OAuthClientDialog />}
      />
      <DataTable
        data={clients}
        getRowId={(client) => client.clientId}
        columns={columns}
        renderListItem={(client) => (
          <div className="flex items-start gap-3 px-4 py-3 text-sm">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <ClientIdentity client={client} />
              <div className="flex flex-wrap gap-x-2 text-muted-foreground">
                {getTypeLabel(client)}
                <span aria-hidden="true">·</span>
                <AccessLink client={client} />
              </div>
            </div>
            <OAuthClientActions client={client} />
          </div>
        )}
        emptyMessage={m.clients_empty()}
        emptyDescription={m.clients_empty_description()}
      />
    </Page>
  );
}
