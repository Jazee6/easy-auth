import { createFileRoute, redirect } from "@tanstack/react-router";
import * as v from "valibot";
import { fetchAuthoritativeSession } from "@/lib/auth-server";
import { getRouteRedirect, normalizeEmail } from "@/lib/auth-policy";
import { VerifyEmailForm } from "@/components/verify-email-form";
import { privatePageHead } from "@/lib/page-metadata";
import { m } from "@/paraglide/messages";

const searchSchema = v.object({
  email: v.optional(v.pipe(v.string(), v.trim(), v.email())),
});

export const Route = createFileRoute("/verify-email")({
  head: () => privatePageHead(m.verify_page_title()),
  validateSearch: (search: Record<string, unknown>): { email?: string; codeSent?: true } => {
    const result = v.safeParse(searchSchema, search);
    return {
      ...(result.success && result.output.email
        ? { email: normalizeEmail(result.output.email) }
        : {}),
      // Signed OAuth queries keep every value as a string.
      ...(search.codeSent === true || search.codeSent === "true"
        ? { codeSent: true as const }
        : {}),
    };
  },
  beforeLoad: async () => {
    const session = await fetchAuthoritativeSession();
    const redirectPath = getRouteRedirect({
      pathname: "/verify-email",
      hasSession: Boolean(session?.session),
    });

    if (redirectPath) {
      throw redirect({ to: redirectPath });
    }
  },
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { email, codeSent = false } = Route.useSearch();

  return <VerifyEmailForm initialEmail={email} codeSent={codeSent} />;
}
