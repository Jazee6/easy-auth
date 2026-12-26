import * as React from "react";
import { useRouter } from "@tanstack/react-router";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { PageSection } from "@/components/page";
import { getSessionDeviceName, SessionItem } from "@/components/session-item";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ItemGroup } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { accountSecurityError, accountSecurityErrorCode } from "@/lib/account-security";
import type { SelfServiceAccountSession } from "@/lib/admin-sessions";
import { authClient, redirectAfterLogout } from "@/lib/auth-client";
import { revokeAccountOwnedSession, revokeOtherAccountSessions } from "@/lib/auth-server";
import { m } from "@/paraglide/messages";

function FreshSessionRequiredFooter({ onError }: { onError: (message: string) => void }) {
  const [pending, setPending] = React.useState(false);

  const signInAgain = async () => {
    setPending(true);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        onError(accountSecurityError(result.error, m.sign_out_error()));
        return;
      }
      redirectAfterLogout();
    } catch (error) {
      onError(accountSecurityError(error, m.sign_out_error()));
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialogFooter>
      <AlertDialogCancel disabled={pending}>{m.action_cancel()}</AlertDialogCancel>
      <AlertDialogAction loading={pending} disabled={pending} onClick={() => void signInAgain()}>
        {m.session_sign_in_again()}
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
          {m.session_end()}
        </Button>
      }
      title={m.session_end_title()}
      description={m.session_end_description({ device: getSessionDeviceName(session) })}
      confirmLabel={m.session_end()}
      getErrorMessage={(cause) => accountSecurityError(cause, m.session_end_failed())}
      renderErrorFooter={freshSessionFooter}
      onConfirm={async () => {
        await revokeAccountOwnedSession({ data: { sessionId: session.sessionId } });
        toast.add({ title: m.session_ended(), type: "success" });
        void router.invalidate();
      }}
    />
  );
}

function TerminateOtherSessions() {
  const router = useRouter();
  return (
    <ConfirmActionDialog
      trigger={
        <Button variant="outline" size="sm">
          {m.sessions_end_others()}
        </Button>
      }
      title={m.sessions_end_others_title()}
      description={m.sessions_end_others_description()}
      confirmLabel={m.sessions_end_others()}
      getErrorMessage={(cause) => accountSecurityError(cause, m.sessions_end_others_failed())}
      renderErrorFooter={freshSessionFooter}
      onConfirm={async () => {
        await revokeOtherAccountSessions();
        toast.add({ title: m.sessions_ended_others(), type: "success" });
        void router.invalidate();
      }}
    />
  );
}

export function AccountOwnedSessions({ sessions }: { sessions: SelfServiceAccountSession[] }) {
  return (
    <PageSection
      title={m.sessions_title()}
      description={m.sessions_description()}
      actions={sessions.some((session) => !session.isCurrent) && <TerminateOtherSessions />}
    >
      <ItemGroup className="gap-3">
        {sessions.map((session) => (
          <SessionItem
            key={session.sessionId}
            session={session}
            badge={session.isCurrent && <Badge variant="secondary">{m.session_current()}</Badge>}
            action={!session.isCurrent && <RevokeOwnedSession session={session} />}
          />
        ))}
      </ItemGroup>
    </PageSection>
  );
}
