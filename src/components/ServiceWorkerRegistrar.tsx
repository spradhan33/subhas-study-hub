"use client";

import { useEffect } from "react";

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    } else if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      // Register in dev only if served on localhost so PWA installability works locally too
      if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
        navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      }
    }
  }, []);

  return null;
}
