import { useRouter } from "@tanstack/react-router";
import { MonitorSmartphoneIcon } from "lucide-react";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { PageSection } from "@/components/page";
import { getSessionDeviceName, SessionItem } from "@/components/session-item";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ItemGroup } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { revokeAccountSession, revokeAllAccountSessions } from "@/lib/admin-server";
import type { SafeAccountSession } from "@/lib/admin-sessions";
import { m } from "@/paraglide/messages";

interface AccountSessionsProps {
  accountId: string;
  accountName: string;
  sessions: SafeAccountSession[];
}

function RevokeSessionAction({
  accountId,
  accountName,
  session,
}: Omit<AccountSessionsProps, "sessions"> & { session: SafeAccountSession }) {
  const router = useRouter();
  return (
    <ConfirmActionDialog
      trigger={
        <Button variant="outline" size="sm">
          {m.account_session_revoke()}
        </Button>
      }
      title={m.account_session_revoke_title()}
      description={m.account_session_revoke_description({
        name: accountName,
        device: getSessionDeviceName(session),
      })}
      confirmLabel={m.account_session_revoke()}
      getErrorMessage={() => m.account_session_revoke_failed()}
      onConfirm={async () => {
        await revokeAccountSession({ data: { accountId, sessionId: session.sessionId } });
        toast.add({ title: m.account_session_revoked(), type: "success" });
        void router.invalidate();
      }}
    />
  );
}

function RevokeAllSessionsAction({
  accountId,
  accountName,
}: Omit<AccountSessionsProps, "sessions">) {
  const router = useRouter();
  return (
    <ConfirmActionDialog
      trigger={
        <Button variant="outline" size="sm">
          {m.account_sessions_revoke()}
        </Button>
      }
      title={m.account_sessions_revoke_title()}
      description={m.account_sessions_revoke_description({ name: accountName })}
      confirmLabel={m.account_sessions_revoke()}
      getErrorMessage={() => m.account_sessions_revoke_failed()}
      onConfirm={async () => {
        await revokeAllAccountSessions({ data: { accountId } });
        toast.add({ title: m.account_sessions_revoked(), type: "success" });
        void router.invalidate();
      }}
    />
  );
}

export function AccountSessions({ accountId, accountName, sessions }: AccountSessionsProps) {
  return (
    <PageSection
      title={m.sessions_title()}
      actions={
        sessions.length > 0 && (
          <RevokeAllSessionsAction accountId={accountId} accountName={accountName} />
        )
      }
    >
      {sessions.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MonitorSmartphoneIcon />
            </EmptyMedia>
            <EmptyTitle>{m.account_sessions_empty()}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <ItemGroup className="gap-3">
          {sessions.map((session) => (
            <SessionItem
              key={session.sessionId}
              session={session}
              action={
                <RevokeSessionAction
                  accountId={accountId}
                  accountName={accountName}
                  session={session}
                />
              }
            />
          ))}
        </ItemGroup>
      )}
    </PageSection>
  );
}
