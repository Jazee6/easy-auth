import { createFileRoute, redirect } from "@tanstack/react-router";
import { fetchAuthoritativeSession } from "@/lib/auth-server";
import { getRouteRedirect } from "@/lib/auth-policy";
import { publicPageHead } from "@/lib/page-metadata";
import { useInstanceConfig } from "@/lib/instance-config";
import { RegistrationClosed } from "@/components/registration-closed";
import { SignupForm } from "@/components/signup-form";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/signup")({
  head: () => publicPageHead(m.action_create_account(), "/signup"),
  beforeLoad: async () => {
    const session = await fetchAuthoritativeSession();
    const redirectPath = getRouteRedirect({
      pathname: "/signup",
      hasSession: Boolean(session?.session),
    });

    if (redirectPath) {
      throw redirect({ to: redirectPath });
    }
  },
  component: SignupPage,
});

function SignupPage() {
  const { isRegistrationOpen } = useInstanceConfig();

  return isRegistrationOpen ? <SignupForm /> : <RegistrationClosed />;
}
