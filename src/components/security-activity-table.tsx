import { Link } from "@tanstack/react-router";
import { Ban, LockOpen, LogOut, MonitorSmartphone } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { DataTable, type DataTableColumnDef } from "@/components/data-table";
import { LocalDateTime } from "@/components/local-date-time";
import { RelativeTime } from "@/components/relative-time";
import { RichMessage } from "@/components/rich-message";
import { Badge } from "@/components/ui/badge";
import {
  formatBanDuration,
  formatBanReason,
  formatSecurityActivityAction,
  type SecurityActivityAction,
  type SecurityActivityDetails,
  type SecurityActivityItem,
} from "@/lib/admin-security";
import { m } from "@/paraglide/messages";

const actionIcons: Record<SecurityActivityAction, LucideIcon> = {
  ban: Ban,
  unban: LockOpen,
  "revoke-session": LogOut,
  "revoke-all-sessions": MonitorSmartphone,
};

function SecurityActivityActionBadge({ action }: { action: SecurityActivityAction }) {
  const Icon = actionIcons[action];
  return (
    <Badge variant={action === "ban" ? "destructive" : "outline"}>
      <Icon aria-hidden="true" />
      {formatSecurityActivityAction(action)}
    </Badge>
  );
}

function TargetLink({ item }: { item: SecurityActivityItem }) {
  return (
    <div className="min-w-0">
      <Link
        to="/admin/accounts/$accountId"
        params={{ accountId: item.targetAccountId }}
        className="font-medium underline-offset-4 hover:underline focus-visible:underline"
      >
        {item.targetName}
      </Link>
      <p className="text-xs break-all text-muted-foreground">{item.targetEmail}</p>
    </div>
  );
}

function ActionDetails({ details }: { details: SecurityActivityDetails }) {
  if (details.sessionId) {
    return <span className="font-mono text-xs break-all">{details.sessionId}</span>;
  }
  if (!details.reason && !details.duration) return null;
  return (
    <div>
      {details.reason && <p>{formatBanReason(details.reason)}</p>}
      {details.duration && (
        <p className="text-xs text-muted-foreground">
          {formatBanDuration(details.duration)}
          {typeof details.expiresAt === "number" && (
            <>
              {" · "}
              <RichMessage
                parts={m.ban_until.parts()}
                tags={{ date: () => <LocalDateTime value={details.expiresAt!} /> }}
              />
            </>
          )}
        </p>
      )}
    </div>
  );
}

const targetColumn: DataTableColumnDef<SecurityActivityItem> = {
  id: "target",
  header: () => m.column_account(),
  cell: ({ row }) => <TargetLink item={row.original} />,
};

const accountColumns: DataTableColumnDef<SecurityActivityItem>[] = [
  {
    accessorKey: "action",
    header: () => m.column_action(),
    cell: ({ row }) => <SecurityActivityActionBadge action={row.original.action} />,
  },
  {
    id: "details",
    header: () => m.column_details(),
    cell: ({ row }) => <ActionDetails details={row.original.details} />,
  },
  {
    id: "actor",
    header: () => m.column_administrator(),
    cell: ({ row }) => row.original.actorName,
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

const globalColumns = [targetColumn, ...accountColumns];

export function SecurityActivityTable({
  activity,
  global = false,
}: {
  activity: SecurityActivityItem[];
  /** Also names the account each action was taken on. */
  global?: boolean;
}) {
  return (
    <DataTable
      data={activity}
      getRowId={(item) => item.activityId}
      columns={global ? globalColumns : accountColumns}
      renderListItem={(item) => (
        <div className="flex flex-col gap-2 px-4 py-3 text-sm">
          {global && <TargetLink item={item} />}
          <div className="flex items-center justify-between gap-3">
            <SecurityActivityActionBadge action={item.action} />
            <span className="text-xs">
              <RelativeTime value={item.createdAt} />
            </span>
          </div>
          <ActionDetails details={item.details} />
          <p className="text-xs text-muted-foreground">
            {m.security_activity_by({ name: item.actorName })}
          </p>
        </div>
      )}
      emptyMessage={m.security_activity_empty()}
      emptyDescription={m.security_activity_empty_description()}
    />
  );
}
