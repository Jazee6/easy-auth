import { createFileRoute, redirect } from "@tanstack/react-router";

import { parseSecuritySearch } from "@/lib/security-search";

/** Sign-in methods moved to Security. Identity providers and sign-in still return to this address. */
export const Route = createFileRoute("/_account/sign-in-methods")({
  validateSearch: parseSecuritySearch,
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/security", search, replace: true });
  },
});
