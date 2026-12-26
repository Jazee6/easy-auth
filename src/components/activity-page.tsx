import type { ReactNode } from "react";
import { Link, linkOptions } from "@tanstack/react-router";

import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { m } from "@/paraglide/messages";

const views = [
  {
    label: m.activity_security,
    link: linkOptions({ to: "/admin/security-activity", search: { q: "", page: 1 } }),
  },
  {
    label: m.activity_management,
    link: linkOptions({ to: "/admin/management-activity", search: { page: 1 } }),
  },
];

/** Security and management activity share one entry, yet keep separate records and addresses. */
export function ActivityPage({ children }: { children: ReactNode }) {
  return (
    <Page>
      <div className="flex flex-col gap-4">
        <PageHeader title={m.nav_activity()} />
        <nav aria-label={m.nav_activity()} className="flex gap-4 border-b">
          {views.map(({ label, link }) => (
            <Link
              key={link.to}
              {...link}
              activeOptions={{ includeSearch: false }}
              className="-mb-px border-b-2 border-transparent py-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground focus-visible:underline data-[status=active]:border-primary data-[status=active]:text-foreground"
            >
              {label()}
            </Link>
          ))}
        </nav>
      </div>
      {children}
    </Page>
  );
}
