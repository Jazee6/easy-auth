import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { InfoIcon } from "lucide-react";

import { FlowPage } from "@/components/flow-page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { HomeLink } from "@/components/home-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { LOGOUT_CONFIRM_ACTION, type LogoutSearch } from "@/lib/logout-presentation";
import { m } from "@/paraglide/messages";

export function LogoutCard({ step, unregistered }: LogoutSearch) {
  if (step === "confirm") return <LogoutConfirmation />;
  if (step === "signed-out") return <SignedOut unregistered={Boolean(unregistered)} />;
  return <LogoutError />;
}

function LogoutConfirmation() {
  const [submitting, setSubmitting] = useState(false);

  return (
    <FlowPage title={m.logout_confirm_title()} description={m.logout_confirm_description()}>
      {/* A native form lets the browser follow the provider's redirect back to the application. */}
      <form
        method="post"
        action={LOGOUT_CONFIRM_ACTION}
        onSubmit={() => setSubmitting(true)}
        className="flex flex-col gap-3"
      >
        <input type="hidden" name="action" value="confirm" />
        <Button type="submit" loading={submitting}>
          {m.action_sign_out()}
        </Button>
        <Link to="/profile" className={buttonVariants({ variant: "outline" })}>
          {m.logout_stay()}
        </Link>
      </form>
    </FlowPage>
  );
}

function SignedOut({ unregistered }: { unregistered: boolean }) {
  return (
    <FlowPage title={m.logout_done_title()} description={m.logout_done_description()}>
      <div className="flex flex-col gap-3">
        {unregistered && (
          <Alert>
            <InfoIcon />
            <AlertDescription>{m.logout_unregistered()}</AlertDescription>
          </Alert>
        )}
        <Link to="/login" className={buttonVariants()}>
          {m.action_sign_in()}
        </Link>
      </div>
    </FlowPage>
  );
}

function LogoutError() {
  return (
    <FlowPage title={m.logout_error_title()} description={m.logout_error_description()}>
      <HomeLink className={buttonVariants({ variant: "outline", className: "w-full" })}>
        {m.logout_back()}
      </HomeLink>
    </FlowPage>
  );
}
