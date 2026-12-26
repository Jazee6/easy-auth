import { readFile } from "node:fs/promises";
import { describe, expect, test } from "bun:test";

import {
  APPLICATION_LANGUAGE_COOKIE,
  getApplicationLanguage,
  parseUiLocales,
  rememberApplicationLanguage,
} from "./interface-language";

const authorizeUrl = "https://auth.example/api/auth/oauth2/authorize";

function request(url: string, cookie?: string): Request {
  return new Request(url, { headers: cookie ? { cookie } : {} });
}

describe("interface language", () => {
  test("picks the first supported language of ui_locales", () => {
    expect(parseUiLocales("zh-CN en")).toBe("zh");
    expect(parseUiLocales("fr-CA en-GB zh")).toBe("en");
    expect(parseUiLocales("fr de")).toBeUndefined();
    expect(parseUiLocales("")).toBeUndefined();
    expect(parseUiLocales(null)).toBeUndefined();
  });

  test("reads the application's request before the remembered one", () => {
    const cookie = `other=1; ${APPLICATION_LANGUAGE_COOKIE}=zh`;
    expect(getApplicationLanguage(request("https://auth.example/login", cookie))).toBe("zh");
    expect(
      getApplicationLanguage(request("https://auth.example/login?ui_locales=en", cookie)),
    ).toBe("en");
    expect(
      getApplicationLanguage(
        request("https://auth.example/login", `${APPLICATION_LANGUAGE_COOKIE}=xx`),
      ),
    ).toBeUndefined();
  });

  test("remembers a supported request for the rest of the flow", () => {
    const response = rememberApplicationLanguage(
      request(`${authorizeUrl}?ui_locales=zh-CN`),
      new Response(),
    );
    expect(response.headers.getSetCookie()).toEqual([
      `${APPLICATION_LANGUAGE_COOKIE}=zh; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax; Secure`,
    ]);
  });

  test("forgets the previous application when a flow starts without a language", () => {
    const cookie = `${APPLICATION_LANGUAGE_COOKIE}=zh`;
    const started = rememberApplicationLanguage(request(authorizeUrl, cookie), new Response());
    expect(started.headers.getSetCookie()[0]).toContain("Max-Age=0");

    for (const untouched of [
      request("https://auth.example/login", cookie),
      request(authorizeUrl),
      request(`${authorizeUrl}?ui_locales=fr`),
    ]) {
      expect(rememberApplicationLanguage(untouched, new Response()).headers.getSetCookie()).toEqual(
        [],
      );
    }
  });
});

describe("messages", () => {
  test("cover the same keys and parameters in every language", async () => {
    const parameters = (text: string) =>
      [...text.matchAll(/\{[#/]?[a-zA-Z]+\}/g)].map(([match]) => match).sort();

    for (const name of ["common", "auth", "account", "admin", "landing", "legal"]) {
      const [en, zh]: Record<string, string>[] = await Promise.all(
        ["en", "zh"].map((locale) =>
          readFile(`messages/${locale}/${name}.json`, "utf8").then(JSON.parse),
        ),
      );
      expect(Object.keys(zh)).toEqual(Object.keys(en));
      for (const [key, text] of Object.entries(en)) {
        expect({ key, parameters: parameters(zh[key]) }).toEqual({
          key,
          parameters: parameters(text),
        });
      }
    }
  });
});
