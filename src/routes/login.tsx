import { createFileRoute, redirect } from "@tanstack/react-router";
import { fetchAuthoritativeSession } from "@/lib/auth-server";
import { getRouteRedirect, isExternalIdentityProvider } from "@/lib/auth-policy";
import { publicPageHead } from "@/lib/page-metadata";
import { LoginForm } from "@/components/login-form";
import { m } from "@/paraglide/messages";

interface LoginSearch {
  error?: string;
  provider?: "google" | "github";
  returnTo?: string;
}

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    ...(typeof search.error === "string" ? { error: search.error } : {}),
    ...(isExternalIdentityProvider(search.provider) ? { provider: search.provider } : {}),
    ...(typeof search.returnTo === "string" ? { returnTo: search.returnTo } : {}),
  }),
  head: () => publicPageHead(m.login_page_title(), "/login"),
  beforeLoad: async ({ search }) => {
    if (search.returnTo) {
      return;
    }
    const session = await fetchAuthoritativeSession();
    const redirectPath = getRouteRedirect({
      pathname: "/login",
      hasSession: Boolean(session?.session),
    });

    if (redirectPath) {
      throw redirect({ to: redirectPath });
    }
  },
  component: LoginPage,
});

function LoginPage() {
  const { error, provider, returnTo } = Route.useSearch();

  return <LoginForm oauthError={error} oauthProvider={provider} returnTo={returnTo} />;
}
