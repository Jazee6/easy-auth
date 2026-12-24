import { describe, expect, test } from "bun:test";

import { isOfficialInstance } from "./official-site";
import { getOperator } from "./operator";

describe("Operator details", () => {
  test("stay empty when the deployment does not configure them", () => {
    expect(getOperator({ OPERATOR_NAME: " " })).toEqual({ name: null, contact: null });
  });

  test("link only email addresses and HTTPS URLs", () => {
    const hrefOf = (contact: string) => getOperator({ OPERATOR_CONTACT: contact }).contact?.href;
    expect(hrefOf("privacy@example.com")).toBe("mailto:privacy@example.com");
    expect(hrefOf("https://example.com/contact")).toBe("https://example.com/contact");
    expect(hrefOf("http://example.com")).toBeNull();
    expect(hrefOf("javascript:alert(1)")).toBeNull();
    expect(hrefOf("1 Example Street")).toBeNull();
  });
});

describe("Official instance", () => {
  test("is recognized by origin alone", () => {
    expect(isOfficialInstance("https://account.vuiki.com/")).toBe(true);
    expect(isOfficialInstance("https://auth.example.com")).toBe(false);
    expect(isOfficialInstance("https://account.vuiki.com.example.com")).toBe(false);
  });
});
