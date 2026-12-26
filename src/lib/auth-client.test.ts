import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";

const callback = "https://client.example/callback?code=single-use&state=state";
const original = { fetch: globalThis.fetch, window: globalThis.window };

let client: typeof import("./auth-client");
let navigations: string[] = [];
let respond: () => Response;

// The auth client captures fetch when its module loads, so both globals are replaced first.
beforeAll(async () => {
  const location = {
    origin: "https://auth.example",
    search: "?client_id=client&sig=signature",
    get href() {
      return `https://auth.example/login${this.search}`;
    },
    set href(url: string) {
      navigations.push(url);
    },
    assign: (url: string) => navigations.push(url),
    replace: (url: string) => navigations.push(url),
  };
  globalThis.window = { location } as unknown as typeof globalThis.window;
  globalThis.fetch = (async () => respond()) as unknown as typeof fetch;
  client = await import("./auth-client");
});

afterAll(() => {
  globalThis.fetch = original.fetch;
  if (original.window === undefined) Reflect.deleteProperty(globalThis, "window");
  else globalThis.window = original.window;
});

beforeEach(() => {
  navigations = [];
  respond = () => Response.json({ redirect: true, url: callback });
});

describe("OAuth redirects back to the requesting application", () => {
  test("consent decisions navigate exactly once", async () => {
    for (const accept of [true, false]) {
      navigations = [];
      expect(await client.submitOAuthConsent(accept)).toBeNull();
      expect(navigations).toEqual([callback]);
    }
  });

  test("continuing a pending authorization navigates exactly once", async () => {
    expect(await client.continuePendingOAuth()).toBe(true);
    expect(navigations).toEqual([callback]);
  });

  test("failures stay on the page", async () => {
    respond = () => Response.json({ message: "Consent expired" }, { status: 400 });
    expect(await client.submitOAuthConsent(true)).toBe(
      "Unable to complete authorization. Return to the application and try again.",
    );
    const failure = await client.continuePendingOAuth().catch((error: unknown) => error);
    expect(failure).toEqual(new Error("Consent expired"));
    expect(navigations).toEqual([]);
  });

  test("a response without a redirect is not treated as leaving", async () => {
    respond = () => Response.json({ redirect: false, url: callback });
    expect(await client.submitOAuthConsent(true)).toBe(
      "Unable to complete authorization. Return to the application and try again.",
    );
    expect(await client.continuePendingOAuth()).toBe(false);
    expect(navigations).toEqual([]);
  });
});
