import * as React from "react";
import { useRouter } from "@tanstack/react-router";
import { MonitorSmartphoneIcon } from "lucide-react";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { LocalDateTime } from "@/components/local-date-time";
import { PageSection } from "@/components/page";
import { RichMessage } from "@/components/rich-message";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { accountSecurityError, accountSecurityErrorCode } from "@/lib/account-security";
import type { SelfServiceAccountSession } from "@/lib/admin-sessions";
import { authClient, redirectAfterLogout } from "@/lib/auth-client";
import { revokeAccountOwnedSession, revokeOtherAccountSessions } from "@/lib/auth-server";
import { m } from "@/paraglide/messages";

function getDeviceName(session: SelfServiceAccountSession): string {
  return m.session_device({ browser: session.browser, system: session.operatingSystem });
}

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
      description={m.session_end_description({ device: getDeviceName(session) })}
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
          <Item key={session.sessionId} variant="outline">
            <ItemMedia variant="icon">
              <MonitorSmartphoneIcon />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>
                {getDeviceName(session)}
                {session.isCurrent && <Badge variant="secondary">{m.session_current()}</Badge>}
              </ItemTitle>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
                <span className="break-all">{session.ipAddress}</span>
                <span>
                  <RichMessage
                    parts={m.session_last_active.parts()}
                    tags={{ date: () => <LocalDateTime value={session.updatedAt} /> }}
                  />
                </span>
                <span>
                  <RichMessage
                    parts={m.session_expires.parts()}
                    tags={{ date: () => <LocalDateTime value={session.expiresAt} format="date" /> }}
                  />
                </span>
              </div>
            </ItemContent>
            {!session.isCurrent && (
              <ItemActions>
                <RevokeOwnedSession session={session} />
              </ItemActions>
            )}
          </Item>
        ))}
      </ItemGroup>
    </PageSection>
  );
}
