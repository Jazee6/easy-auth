import type { ComponentProps } from "react";
import { Link, linkOptions, useLocation, type LinkOptions } from "@tanstack/react-router";
import {
  ActivityIcon,
  AppWindowIcon,
  IdCardIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  ShieldIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

import { NavUser } from "@/components/nav-user";
import { hasAdministratorRole } from "@/lib/oauth-policy";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { m } from "@/paraglide/messages";

interface NavigationItem {
  label: () => string;
  icon: LucideIcon;
  link: LinkOptions;
  isActive: (pathname: string) => boolean;
}

const accountNavigation: NavigationItem[] = [
  {
    label: m.nav_profile,
    icon: UserIcon,
    link: linkOptions({ to: "/profile" }),
    isActive: (pathname) => pathname === "/profile",
  },
  {
    label: m.nav_security,
    icon: ShieldIcon,
    link: linkOptions({ to: "/security" }),
    isActive: (pathname) => pathname === "/security",
  },
  {
    label: m.nav_applications,
    icon: LayoutGridIcon,
    link: linkOptions({ to: "/applications" }),
    isActive: (pathname) => pathname === "/applications",
  },
];

const adminNavigation: NavigationItem[] = [
  {
    label: m.nav_dashboard,
    icon: LayoutDashboardIcon,
    link: linkOptions({ to: "/admin" }),
    isActive: (pathname) => pathname === "/admin" || pathname === "/admin/",
  },
  {
    label: m.nav_accounts,
    icon: UsersIcon,
    link: linkOptions({
      to: "/admin/accounts",
      search: { q: "", sort: "createdAt", direction: "desc", page: 1 },
    }),
    isActive: (pathname) => pathname.startsWith("/admin/accounts"),
  },
  {
    label: m.nav_clients,
    icon: AppWindowIcon,
    link: linkOptions({ to: "/admin/clients" }),
    isActive: (pathname) => pathname.startsWith("/admin/clients"),
  },
  {
    label: m.nav_activity,
    icon: ActivityIcon,
    link: linkOptions({ to: "/admin/security-activity", search: { q: "", page: 1 } }),
    isActive: (pathname) =>
      pathname.startsWith("/admin/security-activity") ||
      pathname.startsWith("/admin/management-activity"),
  },
];

function NavigationMenu({ items }: { items: NavigationItem[] }) {
  const pathname = useLocation({ select: (location) => location.pathname });

  return (
    <SidebarMenu>
      {items.map(({ label, icon: Icon, link, isActive }) => (
        <SidebarMenuItem key={link.to}>
          <SidebarMenuButton
            isActive={isActive(pathname)}
            tooltip={label()}
            render={
              <Link {...link}>
                <Icon />
                <span>{label()}</span>
              </Link>
            }
          />
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

export function AppSidebar({
  user,
  ...props
}: {
  user: {
    name: string;
    email: string;
    image?: string | null;
    role?: string | null;
  };
} & ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={
                <Link to="/profile">
                  <span className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <IdCardIcon className="size-4" />
                  </span>
                  <span className="truncate font-semibold">Easy Auth</span>
                </Link>
              }
            />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{m.nav_account()}</SidebarGroupLabel>
          <SidebarGroupContent>
            <NavigationMenu items={accountNavigation} />
          </SidebarGroupContent>
        </SidebarGroup>
        {hasAdministratorRole(user.role) && (
          <SidebarGroup>
            <SidebarGroupLabel>{m.nav_admin()}</SidebarGroupLabel>
            <SidebarGroupContent>
              <NavigationMenu items={adminNavigation} />
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
