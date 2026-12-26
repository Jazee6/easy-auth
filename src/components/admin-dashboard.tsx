import { Link, linkOptions, type LinkOptions } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { Page, PageSection } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { SecurityActivityTable } from "@/components/security-activity-table";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { AdminDashboardResult } from "@/lib/admin-dashboard";
import { htmlLang } from "@/lib/interface-language";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

function Metric({ label, value, link }: { label: string; value: number; link?: LinkOptions }) {
  const card = (
    <Card size="sm" className={link && "transition-colors group-hover:bg-muted"}>
      <CardContent className="flex flex-col gap-1">
        <span className="flex items-center justify-between gap-2 text-muted-foreground">
          {label}
          {link && <ArrowRight className="size-4" aria-hidden="true" />}
        </span>
        <span className="text-3xl font-semibold tracking-tight tabular-nums">
          {new Intl.NumberFormat(htmlLang[getLocale()]).format(value)}
        </span>
      </CardContent>
    </Card>
  );
  if (!link) return card;
  return (
    <Link
      {...link}
      className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {card}
    </Link>
  );
}

const newestAccounts = { q: "", sort: "createdAt", direction: "desc", page: 1 } as const;

export function AdminDashboard({ dashboard }: { dashboard: AdminDashboardResult }) {
  const { metrics, recentActivity } = dashboard;
  return (
    <Page>
      <PageHeader title={m.nav_dashboard()} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label={m.dashboard_metrics()}>
        <Metric
          label={m.dashboard_accounts()}
          value={metrics.totalAccounts}
          link={linkOptions({
            to: "/admin/accounts",
            search: { ...newestAccounts, sort: "name", direction: "asc" },
          })}
        />
        <Metric
          label={m.dashboard_recent()}
          value={metrics.recentAccounts}
          link={linkOptions({ to: "/admin/accounts", search: newestAccounts })}
        />
        <Metric
          label={m.dashboard_bans()}
          value={metrics.currentBans}
          link={linkOptions({
            to: "/admin/accounts",
            search: { ...newestAccounts, ban: "active" },
          })}
        />
        <Metric label={m.dashboard_sessions()} value={metrics.activeSessions} />
      </section>

      <PageSection
        title={m.dashboard_activity()}
        actions={
          <Link
            to="/admin/security-activity"
            search={{ q: "", page: 1 }}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            {m.dashboard_view_all()}
            <ArrowRight />
          </Link>
        }
      >
        <SecurityActivityTable activity={recentActivity} global />
      </PageSection>
    </Page>
  );
}
