import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { FileQuestionIcon } from "lucide-react";
import { useEffect } from "react";

import { Toaster } from "@/components/ui/toast";
import { HomeLink } from "@/components/home-link";
import { RouteError } from "@/components/route-error";
import { RouteProgress } from "@/components/route-progress";
import { ThemeProvider } from "@/components/theme-provider";
import { buttonVariants } from "@/components/ui/button";
import { fetchInstanceConfig } from "@/lib/instance-config";
import { htmlLang } from "@/lib/interface-language";
import { privatePageHead } from "@/lib/page-metadata";
import { themeBootstrapScript } from "@/lib/theme";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

import appCss from "../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Easy Auth",
      },
      {
        name: "robots",
        content: "noindex, nofollow",
      },
      {
        property: "og:title",
        content: "Easy Auth",
      },
      {
        property: "og:site_name",
        content: "Easy Auth",
      },
      {
        property: "og:type",
        content: "website",
      },
      {
        property: "og:image",
        content: "/og-image.png",
      },
      {
        property: "og:image:type",
        content: "image/png",
      },
      {
        property: "og:image:width",
        content: "1200",
      },
      {
        property: "og:image:height",
        content: "630",
      },
      {
        property: "og:image:alt",
        content: "Easy Auth",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      {
        rel: "icon",
        type: "image/svg+xml",
        href: "/icon.svg",
      },
    ],
  }),
  loader: () => fetchInstanceConfig(),
  // Deployment settings change only with a new deployment.
  staleTime: Infinity,
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
  errorComponent: () => <RouteError />,
});

function NotFound() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = privatePageHead(m.not_found_title()).meta[0].title;
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileQuestionIcon />
          </EmptyMedia>
          <EmptyTitle>{m.not_found_title()}</EmptyTitle>
          <EmptyDescription>{m.not_found_description()}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <HomeLink data-slot="button" className={buttonVariants()}>
            {m.action_home()}
          </HomeLink>
        </EmptyContent>
      </Empty>
    </main>
  );
}

function RootDocument({ children }: { children?: React.ReactNode }) {
  return (
    <html lang={htmlLang[getLocale()]} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
        <HeadContent />
      </head>
      <body>
        <ThemeProvider>
          {children ?? <Outlet />}
          <RouteProgress />
          <Toaster />
          <TanStackDevtools
            config={{
              position: "bottom-right",
            }}
            plugins={[
              {
                name: "Tanstack Router",
                render: <TanStackRouterDevtoolsPanel />,
              },
            ]}
          />
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  );
}
