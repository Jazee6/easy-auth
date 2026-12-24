import { GithubIcon } from "@/components/github-icon";
import { GoogleIcon } from "@/components/google-icon";
import type { ExternalIdentityProvider } from "@/lib/auth-policy";

const icons = { google: GoogleIcon, github: GithubIcon } satisfies Record<
  ExternalIdentityProvider,
  React.ComponentType
>;

export function ExternalIdentityIcon({ provider }: { provider: ExternalIdentityProvider }) {
  const Icon = icons[provider];
  return <Icon />;
}
