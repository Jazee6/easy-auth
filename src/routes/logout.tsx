import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { m } from "@/paraglide/messages";

import { LogoutCard } from "@/components/logout-card";
import { logoutSearchSchema, type LogoutSearch } from "@/lib/logout-presentation";
import { privatePageHead } from "@/lib/page-metadata";

export const Route = createFileRoute("/logout")({
  head: () => privatePageHead(m.logout_page_title()),
  validateSearch: (search): LogoutSearch => {
    const result = v.safeParse(logoutSearchSchema, search);
    return result.success ? result.output : { step: "error" };
  },
  component: LogoutPage,
});

function LogoutPage() {
  const search = Route.useSearch();

  return <LogoutCard {...search} />;
}
