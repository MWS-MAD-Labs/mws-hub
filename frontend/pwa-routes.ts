// Paths the browser must always ask the network for, never answer with the Hub's cached index.html. The first group is
// served by the Hub server, the second by other apps behind the same gateway (see docker-compose-gateway.yml). A card
// that opens /mtss/auth/sso would otherwise show a blank Hub page, because the service worker catches the navigation.
export const SERVER_PREFIXES = [
  "/auth",
  "/apps",
  "/sso",
  "/api",
  "/admin/dashboard-data",
  "/admin/api",
  "/.well-known",
  "/env.js",
];
export const GATEWAY_APP_PREFIXES = [
  "/mtss",
  "/daily-checkin",
  "/idp",
  "/learnspace",
];

const startsAt = (prefix: string) =>
  `^${prefix.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}`;
const escapePattern = (path: string) =>
  path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Navigation denylist for the service worker. The app prefixes only match a whole path segment.
export const NAVIGATION_DENYLIST: RegExp[] = [
  ...SERVER_PREFIXES.map(
    (prefix) =>
      new RegExp(
        prefix === "/admin/dashboard-data"
          ? `${startsAt(prefix)}$`
          : startsAt(prefix),
      ),
  ),
  ...GATEWAY_APP_PREFIXES.map(
    (prefix) => new RegExp(`${startsAt(prefix)}(\\/|$)`),
  ),
];

export const NETWORK_ONLY_PREFIXES = [
  ...SERVER_PREFIXES,
  ...GATEWAY_APP_PREFIXES,
];

// Workbox serializes runtimeCaching callbacks into the generated worker. A callback that closes over an imported
// constant therefore becomes invalid (`NETWORK_ONLY_PREFIXES is not defined`) in production. A RegExp is serialized
// as data and keeps the gateway routes out of the Hub cache without relying on build-time closures.
export const NETWORK_ONLY_PATTERN = new RegExp(
  `^(?:${[
    ...SERVER_PREFIXES.map(escapePattern),
    ...GATEWAY_APP_PREFIXES.map((prefix) => `${escapePattern(prefix)}(?:/|$)`),
  ].join("|")})`,
);
