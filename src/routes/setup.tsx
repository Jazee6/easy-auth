import { createFileRoute, Link } from "@tanstack/react-router";

import { FlowPage } from "@/components/flow-page";
import { SetupForm } from "@/components/setup-form";
import { buttonVariants } from "@/components/ui/button";
import { fetchSetupAvailability } from "@/lib/instance-config";
import { privatePageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/setup")({
  head: () => privatePageHead(m.setup_page_title()),
  loader: () => fetchSetupAvailability(),
  component: SetupPage,
});

function SetupPage() {
  const isAvailable = Route.useLoaderData();

  return isAvailable ? <SetupForm /> : <SetupUnavailable />;
}

function SetupUnavailable() {
  return (
    <FlowPage title={m.setup_unavailable_title()} description={m.setup_unavailable_description()}>
      <Link data-slot="button" className={buttonVariants({ className: "w-full" })} to="/login">
        {m.action_sign_in()}
      </Link>
    </FlowPage>
  );
}
