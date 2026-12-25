/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useSyncExternalStore } from "react";

/** Chrome's own event, which TypeScript does not know: it lets a page ask to install the app. */
type InstallPromptEvent = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const setInstallPrompt = (event: InstallPromptEvent | null) => {
  installPrompt = event;
  listeners.forEach((listener) => listener());
};

/** Call once when the app starts: the browser offers the installation before any page has loaded. */
export const setupInstalledApp = () => {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    setInstallPrompt(event as InstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => setInstallPrompt(null));
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    // The app works without it, only without its offline page and notifications
    navigator.serviceWorker.register("/sw.js").catch(() => {});
};

const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isAppleTouch = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** How this device can install the app: by a question from the browser, by hand on an iPhone, or not (any more). */
export const useInstallApp = () => {
  const prompt = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => installPrompt,
    () => null
  );
  const way = isInstalled() ? null : prompt ? "prompt" : isAppleTouch() ? "by-hand" : null;
  const install = async () => {
    await prompt?.prompt();
    // An event can ask only once
    setInstallPrompt(null);
  };
  return { way, install } as const;
};
