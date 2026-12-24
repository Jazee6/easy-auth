import { useRouter } from "@tanstack/react-router";
import { LayoutGrid } from "lucide-react";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { LocalDateTime } from "@/components/local-date-time";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { revokeApplicationAuthorization } from "@/lib/oauth-server";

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
    <div className="w-full max-w-4xl flex flex-col gap-6">
      <PageHeader
        title="Applications"
        description="Revocation prevents future token use and silent reauthorization. It cannot recall an ID token already delivered or end a relying application's own local session."
      />
      <section className="flex flex-col gap-4" aria-labelledby="authorized-applications-list-title">
        <h2
          id="authorized-applications-list-title"
          className="text-lg font-semibold tracking-tight"
        >
          Applications
        </h2>
        {applications.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <LayoutGrid />
              </EmptyMedia>
              <EmptyTitle>No applications are authorized.</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          applications.map((application) => (
            <div
              key={application.consentId}
              className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex flex-col gap-1">
                <p className="font-medium">{application.clientName ?? "Deleted application"}</p>
                <div className="flex flex-wrap gap-1.5">
                  {application.scopes.map((scope) => (
                    <Badge key={scope} variant="secondary">
                      {scope}
                    </Badge>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Authorized <LocalDateTime value={application.authorizedAt} />
                </p>
              </div>
              <ConfirmActionDialog
                trigger={<Button variant="destructive">Revoke</Button>}
                title={`Revoke ${application.clientName ?? "this application"}?`}
                description="This removes the Application Authorization and invalidates its refresh and access tokens. It does not remove a Sign-in Method or your Easy Auth Session."
                confirmLabel="Revoke authorization"
                getErrorMessage={(cause) =>
                  cause instanceof Error ? cause.message : "Unable to revoke this authorization."
                }
                onConfirm={async () => {
                  await revokeApplicationAuthorization({
                    data: { clientId: application.clientId },
                  });
                  void router.invalidate();
                }}
              />
            </div>
          ))
        )}
      </section>
    </div>
  );
}
