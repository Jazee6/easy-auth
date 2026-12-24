import { createFileRoute } from "@tanstack/react-router";

import { LandingPage } from "@/components/landing-page";
import { loadLandingPage } from "@/lib/instance-config";
import { landingPageHead } from "@/lib/landing-content";

export const Route = createFileRoute("/zh")({
  head: () => landingPageHead("zh"),
  loader: () => loadLandingPage(),
  component: ChineseLandingPage,
});

function ChineseLandingPage() {
  return <LandingPage locale="zh" hasSession={Route.useLoaderData().hasSession} />;
}
