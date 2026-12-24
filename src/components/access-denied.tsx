import { useState } from "react";
import { CircleAlertIcon } from "lucide-react";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { accountSecurityError } from "@/lib/account-security";
import { signInWithAnotherAccount, submitOAuthConsent } from "@/lib/auth-client";
import { useInstanceConfig } from "@/lib/instance-config";

const RETURN_ERROR = "Unable to return to the application. Open it again to start over.";
const SIGN_OUT_ERROR = "Unable to sign out. Try again.";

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
        (message) => message && RETURN_ERROR,
        () => RETURN_ERROR,
      ),
    );

  const switchAccount = () =>
    run("switch", () =>
      signInWithAnotherAccount().then(
        () => null,
        (cause: unknown) => accountSecurityError(cause, SIGN_OUT_ERROR),
      ),
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>No access to {applicationName}</CardTitle>
        <CardDescription>
          <span className="break-all">{accountEmail}</span> is not allowed to use this application.
          {contact && (
            <>
              {" "}
              To request access, contact{" "}
              {contact.href ? (
                <a href={contact.href} className="underline underline-offset-4 hover:text-primary">
                  {contact.label}
                </a>
              ) : (
                contact.label
              )}
              .
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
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
          Return to application
        </Button>
        <Button
          variant="outline"
          className="w-full"
          loading={pending === "switch"}
          disabled={pending !== null}
          onClick={() => void switchAccount()}
        >
          Use another account
        </Button>
      </CardContent>
    </Card>
  );
}
