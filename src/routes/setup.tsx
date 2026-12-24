import { createFileRoute, Link } from "@tanstack/react-router";
import { LockIcon } from "lucide-react";

import { SetupForm } from "@/components/setup-form";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { fetchSetupAvailability } from "@/lib/instance-config";
import { privatePageHead } from "@/lib/page-metadata";

export const Route = createFileRoute("/setup")({
  head: () => privatePageHead("Setup"),
  loader: () => fetchSetupAvailability(),
  component: SetupPage,
});

function SetupPage() {
  const isAvailable = Route.useLoaderData();

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">{isAvailable ? <SetupForm /> : <SetupUnavailable />}</div>
    </div>
  );
}

function SetupUnavailable() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <LockIcon />
        </EmptyMedia>
        <EmptyTitle>Setup is not available</EmptyTitle>
        <EmptyDescription>
          This instance already has an administrator, or SETUP_TOKEN is not configured.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link data-slot="button" className={buttonVariants()} to="/login">
          Log in
        </Link>
      </EmptyContent>
    </Empty>
  );
}
