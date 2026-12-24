import { describe, expect, test } from "bun:test";

import {
  assertProductionAuthEnvironment,
  getEnabledExternalIdentityProviders,
  isRegistrationOpen,
  requiredProductionAuthEnvironment,
  type AuthEnvironment,
} from "./auth-environment";
import { getProfileWriteError, isRateLimitedAuthRequest } from "./auth-policy";

function completeEnvironment(): AuthEnvironment {
  const environment: AuthEnvironment = { DB: {} as D1Database };
  for (const key of requiredProductionAuthEnvironment) environment[key] = `${key}-value`;
  return environment;
}

describe("Production auth configuration", () => {
  test("accepts a complete environment", () => {
    assertProductionAuthEnvironment(completeEnvironment());
  });

  test("names every missing or blank value", () => {
    const environment = completeEnvironment();
    delete environment.TURNSTILE_SECRET_KEY;
    environment.EMAIL_FROM = " ";
    expect(() => assertProductionAuthEnvironment(environment)).toThrow(
      "Missing required Easy Auth configuration: EMAIL_FROM, TURNSTILE_SECRET_KEY",
    );
  });

  test("treats each external identity provider as optional but never half-configured", () => {
    const environment = completeEnvironment();
    expect(getEnabledExternalIdentityProviders(environment)).toEqual([]);

    environment.GITHUB_CLIENT_ID = "github-id";
    expect(getEnabledExternalIdentityProviders(environment)).toEqual([]);
    expect(() => assertProductionAuthEnvironment(environment)).toThrow(
      "Missing required Easy Auth configuration: GITHUB_CLIENT_SECRET",
    );

    environment.GITHUB_CLIENT_SECRET = "github-secret";
    assertProductionAuthEnvironment(environment);
    expect(getEnabledExternalIdentityProviders(environment)).toEqual(["github"]);
  });

  test("opens registration by default and never through a typo", () => {
    expect(isRegistrationOpen({})).toBe(true);
    expect(isRegistrationOpen({ REGISTRATION: "" })).toBe(true);
    expect(isRegistrationOpen({ REGISTRATION: "open" })).toBe(true);
    expect(isRegistrationOpen({ REGISTRATION: "closed" })).toBe(false);
    expect(isRegistrationOpen({ REGISTRATION: "close" })).toBe(false);
    expect(() =>
      assertProductionAuthEnvironment({ ...completeEnvironment(), REGISTRATION: "close" }),
    ).toThrow('REGISTRATION must be "open" or "closed"');
  });

  test("rejects a guessable setup token", () => {
    expect(() =>
      assertProductionAuthEnvironment({ ...completeEnvironment(), SETUP_TOKEN: "short" }),
    ).toThrow("SETUP_TOKEN must have at least 32 characters");
    assertProductionAuthEnvironment({ ...completeEnvironment(), SETUP_TOKEN: "a".repeat(32) });
  });
});

describe("Profile write policy", () => {
  test("requires a bounded name and forbids images at sign-up", () => {
    expect(getProfileWriteError("/sign-up/email", { name: "derived-name" })).toBeNull();
    expect(getProfileWriteError("/sign-up/email", { name: "a".repeat(64) })).toBeNull();
    expect(getProfileWriteError("/sign-up/email", {})).toBe("Name is required");
    expect(getProfileWriteError("/sign-up/email", { name: "a".repeat(101) })).toBe(
      "Name must be at most 100 characters",
    );
    expect(
      getProfileWriteError("/sign-up/email", { name: "n", image: "https://example.com/a.png" }),
    ).toBe("Avatar cannot be set during sign-up");
  });

  test("validates only the fields an update sends", () => {
    expect(getProfileWriteError("/update-user", {})).toBeNull();
    expect(getProfileWriteError("/update-user", { image: null })).toBeNull();
    expect(getProfileWriteError("/update-user", { image: "" })).toBeNull();
    expect(getProfileWriteError("/update-user", { image: "https://example.com/a.png" })).toBeNull();
    expect(getProfileWriteError("/update-user", { image: "http://example.com/a.png" })).toBe(
      "Avatar must be a valid HTTPS URL",
    );
    expect(getProfileWriteError("/update-user", { name: "" })).toBe("Name is required");
    expect(getProfileWriteError("/change-password", { name: "" })).toBeNull();
  });

  test("rejects whitespace padding that would bypass the length limits", () => {
    expect(getProfileWriteError("/update-user", { name: `a${" ".repeat(20_000)}` })).toBe(
      "Name must not start or end with whitespace",
    );
    expect(getProfileWriteError("/sign-up/email", { name: " name" })).toBe(
      "Name must not start or end with whitespace",
    );
    expect(
      getProfileWriteError("/update-user", {
        image: `https://example.com/a.png${" ".repeat(20_000)}`,
      }),
    ).toBe("Avatar URL must not start or end with whitespace");
  });
});

describe("Database rate-limit scope", () => {
  test("limits state-changing methods only", () => {
    expect(["GET", "head", "OPTIONS"].map(isRateLimitedAuthRequest)).toEqual([false, false, false]);
    expect(["POST", "PATCH", "DELETE"].map(isRateLimitedAuthRequest)).toEqual([true, true, true]);
  });
});
