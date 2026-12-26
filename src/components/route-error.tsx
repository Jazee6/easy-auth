import { useRouter } from "@tanstack/react-router";
import { TriangleAlertIcon } from "lucide-react";

import { HomeLink } from "@/components/home-link";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { m } from "@/paraglide/messages";

interface RouteErrorProps {
  title?: string;
  description?: string;
  /** "retry" reloads the failed route; "home" is for errors a retry cannot fix. */
  action?: "retry" | "home";
}

export function RouteError({
  title = m.route_error_title(),
  description = m.route_error_description(),
  action = "retry",
}: RouteErrorProps) {
  const router = useRouter();

  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TriangleAlertIcon />
          </EmptyMedia>
          <EmptyTitle>{title}</EmptyTitle>
          <EmptyDescription>{description}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          {action === "retry" ? (
            <Button onClick={() => void router.invalidate()}>{m.action_retry()}</Button>
          ) : (
            <HomeLink data-slot="button" className={buttonVariants()}>
              {m.action_home()}
            </HomeLink>
          )}
        </EmptyContent>
      </Empty>
    </main>
  );
}
