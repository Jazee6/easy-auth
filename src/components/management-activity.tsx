import { ActivityPage } from "@/components/activity-page";
import { DataTable, type DataTableColumnDef } from "@/components/data-table";
import { ActivityCell } from "@/components/oauth-client-activity";
import { PageNavigation } from "@/components/page-navigation";
import { RelativeTime } from "@/components/relative-time";
import type {
  OAuthClientActivityListResult,
  OAuthClientActivityRecord,
} from "@/lib/oauth-activity";
import { m } from "@/paraglide/messages";

function ClientSnapshot({ record }: { record: OAuthClientActivityRecord }) {
  return (
    <div className="min-w-0">
      <div className="font-medium">{record.clientName}</div>
      <div className="font-mono text-xs break-all text-muted-foreground">{record.clientId}</div>
    </div>
  );
}

const columns: DataTableColumnDef<OAuthClientActivityRecord>[] = [
  {
    accessorKey: "clientName",
    header: () => m.column_application(),
    cell: ({ row }) => <ClientSnapshot record={row.original} />,
  },
  {
    id: "activity",
    header: () => m.column_change(),
    cell: ({ row }) => <ActivityCell record={row.original} />,
  },
  {
    accessorKey: "createdAt",
    header: () => m.column_time(),
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        <RelativeTime value={row.original.createdAt} />
      </span>
    ),
  },
];

export function ManagementActivity({ result }: { result: OAuthClientActivityListResult }) {
  return (
    <ActivityPage>
      <DataTable
        data={result.activity}
        columns={columns}
        getRowId={(record) => record.id}
        renderListItem={(record) => (
          <div className="flex flex-col gap-2 px-4 py-3 text-sm">
            <ActivityCell record={record} />
            <div className="flex items-end justify-between gap-3 pl-6">
              <ClientSnapshot record={record} />
              <span className="shrink-0 text-xs">
                <RelativeTime value={record.createdAt} />
              </span>
            </div>
          </div>
        )}
        emptyMessage={m.client_activity_empty()}
        emptyDescription={m.client_activity_empty_description()}
      />
      <PageNavigation
        page={result.page}
        totalPages={result.totalPages}
        linkTo={(page) => ({ to: "/admin/management-activity", search: { page } })}
      />
    </ActivityPage>
  );
}
