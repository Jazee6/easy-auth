import { Link } from "@tanstack/react-router";

import { FlowPage } from "@/components/flow-page";
import { buttonVariants } from "@/components/ui/button";
import { m } from "@/paraglide/messages";

export function RegistrationClosed() {
  return (
    <FlowPage title={m.signup_closed_title()} description={m.signup_closed_description()}>
      <Link
        data-slot="button"
        to="/login"
        search={true}
        className={buttonVariants({ className: "w-full" })}
      >
        {m.action_sign_in()}
      </Link>
    </FlowPage>
  );
}
