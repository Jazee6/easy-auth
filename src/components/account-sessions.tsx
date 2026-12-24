import { useRouter } from "@tanstack/react-router";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { LocalDateTime } from "@/components/local-date-time";
import { DataTable, type DataTableColumnDef } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { revokeAccountSession, revokeAllAccountSessions } from "@/lib/admin-server";
import type { SafeAccountSession } from "@/lib/admin-sessions";

function RevokeSessionAction({
  accountId,
  accountName,
  session,
}: {
  accountId: string;
  accountName: string;
  session: SafeAccountSession;
}) {
  const router = useRouter();
  return (
    <ConfirmActionDialog
      trigger={
        <Button variant="outline" size="sm">
          Revoke
        </Button>
      }
      title="Revoke Session"
      description={`End this ${accountName} Session immediately?`}
      confirmLabel="Revoke Session"
      getErrorMessage={() =>
        "Unable to revoke the selected Session. Refresh the Account and try again."
      }
      onConfirm={async () => {
        await revokeAccountSession({ data: { accountId, sessionId: session.sessionId } });
        toast.add({
          title: "Session revoked",
          description: `${session.browser} on ${session.operatingSystem} can no longer authenticate.`,
          type: "success",
        });
        void router.invalidate();
      }}
    >
      <div className="flex flex-col gap-2 text-sm">
        <p>
          {session.browser} · {session.operatingSystem} · {session.deviceType}
        </p>
        <p className="text-muted-foreground">
          IP address {session.ipAddress}. This action may sign the Account out immediately on that
          device.
        </p>
      </div>
    </ConfirmActionDialog>
  );
}

function RevokeAllSessionsAction({
  accountId,
  accountName,
}: {
  accountId: string;
  accountName: string;
}) {
  const router = useRouter();
  return (
    <ConfirmActionDialog
      trigger={
        <Button variant="destructive" size="sm">
          Revoke all Sessions
        </Button>
      }
      title="Revoke all Sessions"
      description={`Sign ${accountName} out on every active device immediately?`}
      confirmLabel="Revoke all Sessions"
      getErrorMessage={() => "Unable to revoke all Sessions. Refresh the Account and try again."}
      onConfirm={async () => {
        await revokeAllAccountSessions({ data: { accountId } });
        toast.add({
          title: "All Sessions revoked",
          description: `${accountName} has been signed out on every active device.`,
          type: "success",
        });
        void router.invalidate();
      }}
    >
      <p className="text-sm text-muted-foreground">
        This affects every active Session for this Standard Account and cannot be undone.
      </p>
    </ConfirmActionDialog>
  );
}

function sessionColumns(
  accountId: string,
  accountName: string,
): DataTableColumnDef<SafeAccountSession>[] {
  return [
    {
      id: "device",
      header: "Device",
      cell: ({ row }) => (
        <div className="min-w-48">
          <p className="font-medium">{row.original.browser}</p>
          <p className="text-xs text-muted-foreground">
            {row.original.operatingSystem} · {row.original.deviceType}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "ipAddress",
      header: "IP address",
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.ipAddress}</span>,
    },
    {
      accessorKey: "createdAt",
      header: "Created",
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          <LocalDateTime value={row.original.createdAt} />
        </span>
      ),
    },
    {
      accessorKey: "updatedAt",
      header: "Updated",
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          <LocalDateTime value={row.original.updatedAt} />
        </span>
      ),
    },
    {
      accessorKey: "expiresAt",
      header: "Expires",
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          <LocalDateTime value={row.original.expiresAt} />
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <div className="flex justify-end">
          <RevokeSessionAction
            accountId={accountId}
            accountName={accountName}
            session={row.original}
          />
        </div>
      ),
    },
  ];
}

export function AccountSessions({
  accountId,
  accountName,
  sessions,
}: {
  accountId: string;
  accountName: string;
  sessions: SafeAccountSession[];
}) {
  return (
    <div className="flex flex-col gap-4">
      {sessions.length > 0 && (
        <div className="flex justify-end">
          <RevokeAllSessionsAction accountId={accountId} accountName={accountName} />
        </div>
      )}
      <DataTable
        data={sessions}
        getRowId={(session) => session.sessionId}
        columns={sessionColumns(accountId, accountName)}
        emptyMessage="No active Sessions"
        emptyDescription="This Standard Account has no active authenticated devices."
      />
    </div>
  );
}
