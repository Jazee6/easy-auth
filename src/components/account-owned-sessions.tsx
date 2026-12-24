import * as React from "react";
import { useRouter } from "@tanstack/react-router";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { LocalDateTime } from "@/components/local-date-time";
import { DataTable, type DataTableColumnDef } from "@/components/data-table";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { accountSecurityError, accountSecurityErrorCode } from "@/lib/account-security";
import type { SelfServiceAccountSession } from "@/lib/admin-sessions";
import { authClient, redirectAfterLogout } from "@/lib/auth-client";
import { revokeAccountOwnedSession, revokeOtherAccountSessions } from "@/lib/auth-server";

function FreshSessionRequiredFooter({ onError }: { onError: (message: string) => void }) {
  const [pending, setPending] = React.useState(false);

  const signInAgain = async () => {
    setPending(true);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        onError(accountSecurityError(result.error, "Unable to sign out. Try again."));
        return;
      }
      redirectAfterLogout();
    } catch (error) {
      onError(accountSecurityError(error, "Unable to sign out. Try again."));
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialogFooter>
      <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
      <AlertDialogAction loading={pending} disabled={pending} onClick={() => void signInAgain()}>
        Sign in again
      </AlertDialogAction>
    </AlertDialogFooter>
  );
}

function freshSessionFooter(cause: unknown, showMessage: (message: string) => void) {
  return accountSecurityErrorCode(cause) === "SESSION_NOT_FRESH" ? (
    <FreshSessionRequiredFooter onError={showMessage} />
  ) : null;
}

function RevokeOwnedSession({ session }: { session: SelfServiceAccountSession }) {
  const router = useRouter();
  return (
    <ConfirmActionDialog
      trigger={
        <Button variant="outline" size="sm">
          Terminate
        </Button>
      }
      title="Terminate this Session?"
      description={`${session.browser} on ${session.operatingSystem} will be signed out immediately.`}
      confirmLabel="Terminate Session"
      getErrorMessage={(cause) =>
        accountSecurityError(cause, "Unable to terminate this Session. Refresh and try again.")
      }
      renderErrorFooter={freshSessionFooter}
      onConfirm={async () => {
        await revokeAccountOwnedSession({ data: { sessionId: session.sessionId } });
        toast.add({
          title: "Session terminated",
          description: `${session.browser} on ${session.operatingSystem} can no longer authenticate.`,
          type: "success",
        });
        void router.invalidate();
      }}
    />
  );
}

function TerminateOtherSessions({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  return (
    <ConfirmActionDialog
      trigger={
        <Button variant="outline" disabled={disabled}>
          Terminate other Sessions
        </Button>
      }
      title="Terminate every other Session?"
      description="Every other browser and device will be signed out. This current Session remains active."
      confirmLabel="Terminate other Sessions"
      getErrorMessage={(cause) =>
        accountSecurityError(cause, "Unable to terminate other Sessions. Refresh and try again.")
      }
      renderErrorFooter={freshSessionFooter}
      onConfirm={async () => {
        await revokeOtherAccountSessions();
        toast.add({
          title: "Other Sessions terminated",
          description: "This current Session remains active.",
          type: "success",
        });
        void router.invalidate();
      }}
    />
  );
}

function columns(): DataTableColumnDef<SelfServiceAccountSession>[] {
  return [
    {
      id: "device",
      header: "Device",
      cell: ({ row }) => (
        <div className="min-w-48">
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.browser}</span>
            {row.original.isCurrent && <Badge variant="secondary">Current</Badge>}
          </div>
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
      accessorKey: "updatedAt",
      header: "Last active",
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
          {row.original.isCurrent ? null : <RevokeOwnedSession session={row.original} />}
        </div>
      ),
    },
  ];
}

export function AccountOwnedSessions({ sessions }: { sessions: SelfServiceAccountSession[] }) {
  const hasOtherSessions = sessions.some((session) => !session.isCurrent);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <TerminateOtherSessions disabled={!hasOtherSessions} />
      </div>
      <DataTable
        data={sessions}
        getRowId={(session) => session.sessionId}
        columns={columns()}
        emptyMessage="No active Sessions"
        emptyDescription="No authenticated browser or device Sessions were found for this Account."
      />
    </div>
  );
}
