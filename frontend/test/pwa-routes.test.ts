import { describe, expect, it } from "bun:test";
import { NAVIGATION_DENYLIST, NETWORK_ONLY_PATTERN, NETWORK_ONLY_PREFIXES } from "../pwa-routes";

const denied = (path: string) => NAVIGATION_DENYLIST.some((pattern) => pattern.test(path));

describe("service worker navigation denylist", () => {
  it("lets the apps behind the gateway and the server paths through to the network", () => {
    for (const path of [
      "/mtss/auth/sso",
      "/mtss/",
      "/mtss",
      "/daily-checkin/x",
      "/sso/exchange",
      "/auth/logout",
      "/apps/exima/launch",
      "/admin/dashboard-data",
      "/admin/api/x",
      "/api/gpt-code/account",
      "/env.js",
      "/idp/auth/sso",
      "/idp/",
    ]) {
      expect(denied(path)).toBe(true);
    }
  });

  it("keeps answering the pages of the Hub itself with the app shell", () => {
    for (const path of ["/", "/support-hub", "/profile", "/admin/applications", "/mtssfoo", "/admin/dashboard-data/x"]) {
      expect(denied(path)).toBe(false);
    }
  });

  it("keeps the runtime NetworkOnly list in step", () => {
    expect(NETWORK_ONLY_PREFIXES).toContain("/mtss");
    expect(NETWORK_ONLY_PREFIXES).toContain("/daily-checkin");
    expect(NETWORK_ONLY_PREFIXES).toContain("/idp");
    expect(NETWORK_ONLY_PREFIXES).toContain("/sso");
    expect(NETWORK_ONLY_PREFIXES).toContain("/api");
  });

  it("serializes the NetworkOnly routes without matching lookalike Hub paths", () => {
    for (const path of ["/auth/session", "/api/apps", "/mtss", "/mtss/launch", "/daily-checkin/x", "/idp/"]) {
      expect(NETWORK_ONLY_PATTERN.test(path)).toBe(true);
    }

    for (const path of ["/", "/support-hub", "/mtssfoo", "/daily-checkin-old", "/identity-provider"]) {
      expect(NETWORK_ONLY_PATTERN.test(path)).toBe(false);
    }
  });
});
