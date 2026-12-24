import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { parseRouterSearch, stringifyRouterSearch } from "./lib/router-search";

export function getRouter() {
  return createTanStackRouter({
    routeTree,
    parseSearch: parseRouterSearch,
    stringifySearch: stringifyRouterSearch,
    scrollRestoration: true,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
