import { createFileRoute, redirect } from "@tanstack/react-router";
import * as v from "valibot";
import { fetchAuthoritativeSession } from "@/lib/auth-server";
import { getRouteRedirect, normalizeEmail } from "@/lib/auth-policy";
import { VerifyEmailForm } from "@/components/verify-email-form";
import { privatePageHead } from "@/lib/page-metadata";

const searchSchema = v.object({
  email: v.optional(v.pipe(v.string(), v.trim(), v.email())),
});

export const Route = createFileRoute("/verify-email")({
  head: () => privatePageHead("Verify email"),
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

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <VerifyEmailForm initialEmail={email} codeSent={codeSent} />
      </div>
    </div>
  );
}
