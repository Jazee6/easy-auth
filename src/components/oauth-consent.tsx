import { useState } from "react";
import {
  AtSignIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  ClockIcon,
  IdCardIcon,
  KeyRoundIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react";

import { FlowPage } from "@/components/flow-page";
import { RichMessage } from "@/components/rich-message";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { getInitials } from "@/lib/auth-policy";
import { supportedScopes } from "@/lib/oauth-policy";
import { submitOAuthConsent } from "@/lib/auth-client";
import { m } from "@/paraglide/messages";

const permissions: Record<string, { icon: LucideIcon; label: () => string }> = {
  openid: { icon: IdCardIcon, label: m.consent_scope_openid },
  profile: { icon: UserIcon, label: m.consent_scope_profile },
  email: { icon: AtSignIcon, label: m.consent_scope_email },
  offline_access: { icon: ClockIcon, label: m.consent_scope_offline },
} satisfies Record<(typeof supportedScopes)[number], unknown>;

function getPermission(scope: string) {
  return permissions[scope] ?? { icon: KeyRoundIcon, label: () => scope };
}

/** Only a registered address is shown, so a crafted URL cannot display a misleading host. */
function getRedirectHost(redirectUris: string[], requested?: string): string | null {
  const uri = redirectUris.find((registered) => registered === requested);
  if (!uri) return null;
  try {
    const { host, protocol } = new URL(uri);
    // Native applications can return through a private-use scheme, which has no host.
    return host || protocol.slice(0, -1);
  } catch {
    return null;
  }
}

export function OAuthConsent({
  client,
  scopes,
  redirectUri,
}: {
  client: {
    clientId: string;
    name: string;
    redirectUris: string[];
    account: { name: string; email: string; image: string | null };
  };
  scopes: string[];
  redirectUri?: string;
}) {
  const redirectHost = getRedirectHost(client.redirectUris, redirectUri);
  const [pending, setPending] = useState<"accept" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decide = async (accept: boolean) => {
    setPending(accept ? "accept" : "deny");
    setError(null);
    try {
      const message = await submitOAuthConsent(accept);
      if (message) {
        setError(message);
        setPending(null);
      }
    } catch {
      setError(m.consent_error());
      setPending(null);
    }
  };

  return (
    <FlowPage
      title={m.consent_title({ application: client.name })}
      emblem={getInitials(client.name)}
      note={
        <p className="max-w-sm text-center text-xs text-balance text-muted-foreground">
          {m.consent_revoke()}
        </p>
      }
    >
      <div className="flex flex-col gap-5">
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{error}</AlertTitle>
          </Alert>
        )}

        <Item variant="muted" size="sm">
          <ItemMedia>
            <Avatar>
              {client.account.image && <AvatarImage src={client.account.image} alt="" />}
              <AvatarFallback>{getInitials(client.account.name)}</AvatarFallback>
            </Avatar>
          </ItemMedia>
          <ItemContent className="gap-0">
            <ItemTitle>{client.account.name}</ItemTitle>
            <ItemDescription>{client.account.email}</ItemDescription>
          </ItemContent>
        </Item>

        <ul className="flex flex-col gap-3" aria-label={m.consent_scopes_label()}>
          {scopes.map((scope) => {
            const { icon: Icon, label } = getPermission(scope);
            return (
              <li key={scope} className="flex items-center gap-3">
                <Icon className="size-4 text-primary" aria-hidden="true" />
                {label()}
              </li>
            );
          })}
        </ul>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              loading={pending === "deny"}
              disabled={pending !== null}
              onClick={() => decide(false)}
            >
              {m.consent_deny()}
            </Button>
            <Button
              loading={pending === "accept"}
              disabled={pending !== null}
              onClick={() => decide(true)}
            >
              {m.consent_allow()}
            </Button>
          </div>
          {redirectHost && (
            <p className="text-center text-xs text-muted-foreground">
              <RichMessage
                parts={m.consent_continue.parts({ address: redirectHost })}
                tags={{
                  host: (children) => (
                    <span className="font-medium break-all text-foreground">{children}</span>
                  ),
                }}
              />
            </p>
          )}
        </div>

        <details className="group text-xs text-muted-foreground">
          <summary className="flex cursor-pointer list-none items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            {m.consent_details()}
            <ChevronDownIcon className="size-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt>{m.consent_client_id()}</dt>
            <dd className="font-mono break-all">{client.clientId}</dd>
            <dt>{m.consent_scopes()}</dt>
            <dd className="font-mono">{scopes.join(" ")}</dd>
          </dl>
        </details>
      </div>
    </FlowPage>
  );
}
