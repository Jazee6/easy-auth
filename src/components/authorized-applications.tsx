import { useRouter } from "@tanstack/react-router";
import { LayoutGrid } from "lucide-react";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { LocalDateTime } from "@/components/local-date-time";
import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { RichMessage } from "@/components/rich-message";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { getInitials } from "@/lib/auth-policy";
import { getScopeLabel } from "@/lib/oauth-policy";
import { revokeApplicationAuthorization } from "@/lib/oauth-server";
import { m } from "@/paraglide/messages";

interface AuthorizationItem {
  consentId: string;
  clientId: string;
  clientName: string | null;
  scopes: string[];
  authorizedAt: Date;
}

export function AuthorizedApplications({ applications }: { applications: AuthorizationItem[] }) {
  const router = useRouter();
  return (
    <Page>
      <PageHeader title={m.nav_applications()} description={m.applications_description()} />
      {applications.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <LayoutGrid />
            </EmptyMedia>
            <EmptyTitle>{m.applications_empty()}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <ItemGroup className="gap-3">
          {applications.map((application) => {
            const name = application.clientName ?? m.application_deleted();
            return (
              <Item key={application.consentId} variant="outline">
                <ItemMedia>
                  <Avatar>
                    <AvatarFallback>{getInitials(name)}</AvatarFallback>
                  </Avatar>
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{name}</ItemTitle>
                  <p className="text-muted-foreground">
                    {application.scopes.map(getScopeLabel).join(" · ")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <RichMessage
                      parts={m.application_authorized.parts()}
                      tags={{
                        date: () => (
                          <LocalDateTime value={application.authorizedAt} format="date" />
                        ),
                      }}
                    />
                  </p>
                </ItemContent>
                <ItemActions>
                  <ConfirmActionDialog
                    trigger={
                      <Button variant="outline" size="sm">
                        {m.application_revoke()}
                      </Button>
                    }
                    title={m.application_revoke_title({ application: name })}
                    description={m.application_revoke_description()}
                    confirmLabel={m.application_revoke_submit()}
                    getErrorMessage={() => m.application_revoke_failed()}
                    onConfirm={async () => {
                      await revokeApplicationAuthorization({
                        data: { clientId: application.clientId },
                      });
                      void router.invalidate();
                    }}
                  />
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      )}
    </Page>
  );
}
