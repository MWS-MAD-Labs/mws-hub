import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const read = (file: string) => readFileSync(join(import.meta.dir, "..", file), "utf8");

// Cloudflare held an old /sw.js for hours, so the fixed worker never reached browsers. The current worker and the
// migration path for old installations must never be cached.
describe("service worker caching", () => {
  const nginx = read("nginx.conf");
  const block = (location: string) => {
    const start = nginx.indexOf(location);
    expect(start).toBeGreaterThan(-1);
    return nginx.slice(start, nginx.indexOf("}", start));
  };

  it("registers the worker under its own name", () => {
    expect(read("vite.config.ts")).toContain('filename: "hub-sw.js"');
  });

  it("serves the worker and the files that start it with no-store", () => {
    for (const location of ["location = /hub-sw.js", "location = /registerSW.js", "location = /index.html", "location = /manifest.webmanifest", "location = /sw.js"]) {
      expect(block(location)).toContain("no-cache, no-store, must-revalidate");
      expect(block(location)).toContain("always");
    }
    expect(block("location ~ ^/workbox-")).toContain("no-store");
    expect(block("location ~ ^/workbox-")).toContain("always");
  });

  it("migrates installations that still run the old worker", () => {
    const migrationWorker = read("public/sw.js");
    expect(block("location = /sw.js")).toContain("try_files $uri =404");
    expect(migrationWorker).toContain("self.skipWaiting()");
    expect(migrationWorker).toContain("self.registration.unregister()");
    expect(migrationWorker).toContain("client.navigate(client.url)");
  });

  it("uses separate temporary icon URLs while preserving every production icon for rollback", () => {
    const config = read("vite.config.ts");
    const html = read("index.html");
    const productionIcons = [
      "mws-hub-v2-192x192.png",
      "mws-hub-v2-512x512.png",
      "mws-hub-v2-maskable-192x192.png",
      "mws-hub-v2-maskable-512x512.png",
      "mws-hub-v2-apple-touch-icon.png",
    ];
    const testIcons = ["pwa-update-test-192x192.png", "pwa-update-test-512x512.png"];

    for (const icon of productionIcons) {
      expect(existsSync(join(import.meta.dir, "..", "public", icon))).toBe(true);
    }

    for (const icon of testIcons) {
      expect(config).toContain(`/${icon}`);
      expect(existsSync(join(import.meta.dir, "..", "public", icon))).toBe(true);
    }
    expect(html).toContain("/pwa-update-test-192x192.png");
    expect(html).toContain("/pwa-update-test-apple-touch-icon.png");
    expect(existsSync(join(import.meta.dir, "..", "public", "pwa-update-test-apple-touch-icon.png"))).toBe(true);
  });

  it("emits an independently executable production worker", () => {
    const worker = read("dist/hub-sw.js");
    expect(worker).toContain("skipWaiting");
    expect(worker).toContain("clientsClaim");
    expect(worker).toContain("cleanupOutdatedCaches");
    expect(worker).toContain("NetworkOnly");
    expect(worker).not.toContain("NETWORK_ONLY_PREFIXES");
    expect(worker).not.toContain('url:"sw.js"');
  });

  it("keeps checking for updates while an installed app remains open", () => {
    const entry = read("src/main.tsx");
    expect(entry).toContain("onRegisteredSW");
    expect(entry).toContain("registration.update()");
    expect(entry).toContain('addEventListener("visibilitychange"');
    expect(entry).toContain('addEventListener("online"');
  });
});
