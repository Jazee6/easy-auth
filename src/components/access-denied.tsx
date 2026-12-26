import { useState } from "react";
import { CircleAlertIcon } from "lucide-react";

import { FlowPage } from "@/components/flow-page";
import { RichMessage } from "@/components/rich-message";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { accountSecurityError } from "@/lib/account-security";
import { signInWithAnotherAccount, submitOAuthConsent } from "@/lib/auth-client";
import { getInitials } from "@/lib/auth-policy";
import { useInstanceConfig } from "@/lib/instance-config";
import { m } from "@/paraglide/messages";

export function AccessDenied({
  applicationName,
  accountEmail,
}: {
  applicationName: string;
  accountEmail: string;
}) {
  const { contact } = useInstanceConfig().operator;
  const [pending, setPending] = useState<"return" | "switch" | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Keeps the button busy after success, because the browser is leaving this page. */
  const run = async (action: "return" | "switch", task: () => Promise<string | null>) => {
    setPending(action);
    setError(null);
    const message = await task();
    if (!message) return;
    setError(message);
    setPending(null);
  };

  // Declining through the provider sends the application a standard access_denied error.
  const returnToApplication = () =>
    run("return", () =>
      submitOAuthConsent(false).then(
        (message) => message && m.denied_return_error(),
        () => m.denied_return_error(),
      ),
    );

  const switchAccount = () =>
    run("switch", () =>
      signInWithAnotherAccount().then(
        () => null,
        (cause: unknown) => accountSecurityError(cause, m.sign_out_error()),
      ),
    );

  return (
    <FlowPage
      title={m.denied_title({ application: applicationName })}
      emblem={getInitials(applicationName)}
      description={
        <>
          <RichMessage
            parts={m.denied_description.parts({ address: accountEmail })}
            tags={{
              email: (children) => (
                <strong className="font-medium break-all text-foreground">{children}</strong>
              ),
            }}
          />
          {contact && (
            <>
              {" "}
              <RichMessage
                parts={m.denied_contact.parts({ name: contact.label })}
                tags={{
                  contact: (children) =>
                    contact.href ? (
                      <a
                        href={contact.href}
                        className="underline underline-offset-4 hover:text-primary"
                      >
                        {children}
                      </a>
                    ) : (
                      children
                    ),
                }}
              />
            </>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{error}</AlertTitle>
          </Alert>
        )}
        <Button
          className="w-full"
          loading={pending === "return"}
          disabled={pending !== null}
          onClick={() => void returnToApplication()}
        >
          {m.denied_return()}
        </Button>
        <Button
          variant="outline"
          className="w-full"
          loading={pending === "switch"}
          disabled={pending !== null}
          onClick={() => void switchAccount()}
        >
          {m.denied_switch()}
        </Button>
      </div>
    </FlowPage>
  );
}
