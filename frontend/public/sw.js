// Migration worker for Hub installations created before the active worker was renamed to /hub-sw.js.
// Do not add application caching here: its only job is to release old clients so they load the current app shell.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await self.registration.unregister();
      const windows = await self.clients.matchAll({ type: "window" });
      await Promise.allSettled(windows.map((client) => client.navigate(client.url)));
    })(),
  );
});
