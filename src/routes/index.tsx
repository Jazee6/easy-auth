import { createFileRoute } from "@tanstack/react-router";

import { LandingPage } from "@/components/landing-page";
import { loadLandingPage } from "@/lib/instance-config";
import { landingPageHead } from "@/lib/landing-content";

export const Route = createFileRoute("/")({
  head: () => landingPageHead("en"),
  loader: () => loadLandingPage(),
  component: EnglishLandingPage,
});

function EnglishLandingPage() {
  return <LandingPage locale="en" hasSession={Route.useLoaderData().hasSession} />;
}
