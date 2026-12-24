import { DataTable, type DataTableColumnDef } from "@/components/data-table";
import { ActivityCell } from "@/components/oauth-client-activity";
import { RelativeTime } from "@/components/relative-time";
import { PageHeader } from "@/components/page-header";
import { PageNavigation } from "@/components/page-navigation";
import type {
  OAuthClientActivityListResult,
  OAuthClientActivityRecord,
} from "@/lib/oauth-activity";

export function ManagementActivity({ result }: { result: OAuthClientActivityListResult }) {
  const columns: DataTableColumnDef<OAuthClientActivityRecord>[] = [
    {
      accessorKey: "createdAt",
      header: "When",
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-sm">
          <RelativeTime value={row.original.createdAt} />
        </span>
      ),
    },
    {
      accessorKey: "clientName",
      header: "Application",
      cell: ({ row }) => (
        <div className="min-w-36">
          <div>{row.original.clientName}</div>
          <div className="font-mono text-xs text-muted-foreground">{row.original.clientId}</div>
        </div>
      ),
    },
    {
      id: "activity",
      header: "Activity",
      cell: ({ row }) => <ActivityCell record={row.original} />,
    },
  ];

  return (
    <div className="w-full max-w-7xl flex flex-col gap-6">
      <PageHeader
        title="Management activity"
        description="Changes to OAuth clients you own. Deleted-client snapshots remain here."
      />
      <section className="flex flex-col gap-4" aria-labelledby="management-activity-list-title">
        <h2 id="management-activity-list-title" className="text-lg font-semibold tracking-tight">
          Activity
        </h2>
        <DataTable
          data={result.activity}
          columns={columns}
          getRowId={(record) => record.id}
          emptyMessage="No management activity yet."
        />
        <PageNavigation
          page={result.page}
          totalPages={result.totalPages}
          linkTo={(page) => ({ to: "/admin/management-activity", search: { page } })}
        />
      </section>
    </div>
  );
}
