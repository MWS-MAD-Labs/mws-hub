import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import { syncInitialTheme } from "./lib/theme.ts";
import { listenForInstallPrompt } from "./lib/pwaInstall.ts";
import "./index.css";

syncInitialTheme();

const PWA_UPDATE_INTERVAL_MS = 15 * 60 * 1000;
const PWA_UPDATE_THROTTLE_MS = 60 * 1000;

registerSW({
  immediate: true,
  onRegisteredSW: (_workerUrl, registration) => {
    if (!registration) return;

    // Browsers check a worker when it is registered, but an installed PWA can remain alive in the background for
    // days. Check again while it is running and whenever the user returns to it, without hammering the worker URL on
    // every quick app switch. `autoUpdate` activates the new worker and reloads all Hub clients after this succeeds.
    let lastCheckedAt = Date.now();
    const checkForUpdate = (force = false) => {
      const now = Date.now();
      if (!navigator.onLine || (!force && now - lastCheckedAt < PWA_UPDATE_THROTTLE_MS)) return;

      lastCheckedAt = now;
      void registration.update().catch((error) => {
        console.warn("Unable to check for an MWS Hub update.", error);
      });
    };

    window.setInterval(checkForUpdate, PWA_UPDATE_INTERVAL_MS);
    window.addEventListener("online", () => checkForUpdate(true));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") checkForUpdate();
    });
  },
  onRegisterError: (error) => {
    console.error("Unable to register the MWS Hub service worker.", error);
  },
});
listenForInstallPrompt();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
