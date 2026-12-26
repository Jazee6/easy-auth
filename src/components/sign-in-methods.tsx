import * as React from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";

import { authClient } from "@/lib/auth-client";
import {
  deriveSignInMethodState,
  externalIdentityProviders,
  getExternalIdentityLinkOptions,
  getExternalIdentityProviderName,
  translateSignInMethodsError,
  type ExternalIdentityMethodState,
  type ExternalIdentityProvider,
  type PasskeyItem,
  type SignInMethodAccount,
} from "@/lib/auth-policy";
import { useInstanceConfig } from "@/lib/instance-config";
import { ExternalIdentityIcon } from "@/components/external-identity-icon";
import { PageSection } from "@/components/page";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { PasskeySettings } from "@/components/passkey-settings";
import type { SecuritySearch } from "@/lib/security-search";
import { m } from "@/paraglide/messages";

interface SignInMethodsProps {
  user: {
    id: string;
    email: string;
  };
  accounts: SignInMethodAccount[];
  passkeys?: PasskeyItem[];
  outcome: SecuritySearch;
}

function ExternalIdentityItem({
  provider,
  state,
}: {
  provider: ExternalIdentityProvider;
  state: ExternalIdentityMethodState;
}) {
  const router = useRouter();
  const providerName = getExternalIdentityProviderName(provider);
  const [isLinking, setIsLinking] = React.useState(false);

  const showLinkError = (code: string) => {
    toast.add({
      title: m.method_link_failed({ provider: providerName }),
      description: translateSignInMethodsError(provider, code),
      type: "error",
    });
    setIsLinking(false);
  };

  const linkExternalIdentity = async () => {
    setIsLinking(true);
    try {
      const result = await authClient.linkSocial(getExternalIdentityLinkOptions(provider));
      if (result.error) showLinkError(result.error.code ?? "linking_failed");
    } catch {
      showLinkError("linking_failed");
    }
  };

  const unlinkExternalIdentity = async () => {
    if (!state.accountId) return;
    const result = await authClient.unlinkAccount({ accountId: state.accountId });
    if (result.error) throw result.error;
    toast.add({ title: m.method_unlinked({ provider: providerName }), type: "success" });
    void router.invalidate();
  };

  return (
    <Item variant="outline">
      <ItemMedia variant="icon">
        <ExternalIdentityIcon provider={provider} />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{providerName}</ItemTitle>
        <ItemDescription>
          {state.isLinked ? m.method_linked() : m.method_not_linked()}
          {!state.isEnabled && (
            <span className="mt-1 block">{m.method_provider_off({ provider: providerName })}</span>
          )}
          {state.unlinkReason && <span className="mt-1 block">{state.unlinkReason}</span>}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {!state.isLinked ? (
          <Button
            variant="outline"
            size="sm"
            loading={isLinking}
            disabled={isLinking}
            onClick={linkExternalIdentity}
          >
            {m.method_link()}
          </Button>
        ) : (
          <ConfirmActionDialog
            trigger={
              <Button variant="outline" size="sm" disabled={!state.canUnlink}>
                {m.method_unlink()}
              </Button>
            }
            title={m.method_unlink_title({ provider: providerName })}
            description={m.method_unlink_description({ provider: providerName })}
            confirmLabel={m.method_unlink()}
            getErrorMessage={(cause) =>
              translateSignInMethodsError(
                provider,
                (cause as { code?: string } | null)?.code ?? "unlink_failed",
              )
            }
            onConfirm={unlinkExternalIdentity}
          />
        )}
      </ItemActions>
    </Item>
  );
}

export function SignInMethods({ user, accounts, passkeys = [], outcome }: SignInMethodsProps) {
  const router = useRouter();
  const { externalIdentityProviders: enabledProviders } = useInstanceConfig();
  const methodState = deriveSignInMethodState(accounts, passkeys, enabledProviders);
  const hasShownOutcome = React.useRef(false);
  const { status, error, provider: errorProvider, resume } = outcome;

  React.useEffect(() => {
    // The outcome is shown once; neither a repeated effect nor a reload may repeat it.
    if ((!status && !error) || hasShownOutcome.current) return;
    hasShownOutcome.current = true;

    const linkedProvider = externalIdentityProviders.find(
      (provider) => status === `${provider}-linked`,
    );
    if (linkedProvider) {
      const provider = getExternalIdentityProviderName(linkedProvider);
      toast.add({
        title: m.method_linked_title({ provider }),
        description: m.method_linked_description({ provider }),
        type: "success",
      });
    } else if (error) {
      toast.add({
        title: errorProvider
          ? m.method_link_failed({ provider: getExternalIdentityProviderName(errorProvider) })
          : m.method_link_failed_unknown(),
        description: translateSignInMethodsError(errorProvider, error),
        type: "error",
      });
    }

    void router.navigate({
      to: "/security",
      search: (previous) => ({
        ...previous,
        status: undefined,
        error: undefined,
        provider: undefined,
      }),
      replace: true,
    });
  }, [error, errorProvider, router, status]);

  return (
    <PageSection title={m.methods_title()}>
      <ItemGroup className="gap-3">
        <Item variant="outline">
          <ItemMedia variant="icon">
            <KeyRound />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{m.method_password()}</ItemTitle>
            <ItemDescription>
              {methodState.password.isSet ? m.method_set() : m.method_not_set()}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Link
              data-slot="button"
              className={buttonVariants({ variant: "outline", size: "sm" })}
              to="/forgot-password"
              search={{
                email: user.email,
                action: methodState.password.isSet ? "reset" : "set",
              }}
            >
              {methodState.password.isSet ? m.reset_title() : m.reset_set_title()}
            </Link>
          </ItemActions>
        </Item>

        <PasskeySettings
          userId={user.id}
          resumeRegistration={resume === "add-passkey"}
          passkeys={passkeys}
          canDeletePasskey={(id) => methodState.passkey?.canDelete(id) ?? true}
        />
        {externalIdentityProviders
          .filter((provider) => methodState[provider].isEnabled || methodState[provider].isLinked)
          .map((provider) => (
            <ExternalIdentityItem
              key={provider}
              provider={provider}
              state={methodState[provider]}
            />
          ))}
      </ItemGroup>
    </PageSection>
  );
}
