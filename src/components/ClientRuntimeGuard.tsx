"use client";

import { useEffect } from "react";

const RELOAD_KEY = "opdc_chunk_recovery_done";
const CACHE_CLEAN_KEY = "opdc_cache_clean_v2026_05_25";

function isChunkOrHtmlError(message: string) {
  const text = String(message || "").toLowerCase();
  return (
    text.includes("unexpected token '<'") ||
    text.includes("loading chunk") ||
    text.includes("failed to fetch rsc payload") ||
    text.includes("chunkloaderror") ||
    text.includes("missing:") ||
    text.includes("internal assertion failed") ||
    text.includes("unexpected state")
  );
}

async function clearRuntimeCaches() {
  try {
    if ("indexedDB" in window) {
      const idb = window.indexedDB as any;
      if (typeof idb.databases === "function") {
        const dbs = await idb.databases();
        await Promise.all(
          (dbs || [])
            .filter((d: any) => d?.name && String(d.name).includes("firestore"))
            .map((d: any) => new Promise<void>((resolve) => {
              try {
                const req = window.indexedDB.deleteDatabase(d.name);
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
                req.onblocked = () => resolve();
              } catch {
                resolve();
              }
            }))
        );
      }
    }
  } catch {}

  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister().catch(() => false)));
    }
  } catch {}

  try {
    if ("caches" in window) {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name).catch(() => false)));
    }
  } catch {}
}

export default function ClientRuntimeGuard() {
  useEffect(() => {
    let alive = true;

    // تمت إزالة التنظيف الأولي للحفاظ على PWA Cache للعمل دون اتصال

    const recover = async (message: string) => {
      if (!alive || !isChunkOrHtmlError(message)) return;
      if (sessionStorage.getItem(RELOAD_KEY) === "1") return;
      sessionStorage.setItem(RELOAD_KEY, "1");
      await clearRuntimeCaches();
      const url = new URL(window.location.href);
      url.searchParams.set("_opdc_reload", Date.now().toString());
      window.location.replace(url.toString());
    };

    const onError = (event: ErrorEvent) => {
      recover(event.message || event.error?.message || "");
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason: any = event.reason;
      recover(reason?.message || String(reason || ""));
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);

    return () => {
      alive = false;
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  return null;
}
