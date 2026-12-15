"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const MOBILE_VIEWPORT = "(max-width: 767px)";
const APP_HOSTS = new Set([
  "ceoubb.com",
  "www.ceoubb.com",
  "staging.ceoubb.com",
  "localhost",
  "127.0.0.1",
]);

type NativeCapacitorWindow = Window & {
  Capacitor?: { isNativePlatform?: () => boolean };
  CapacitorCustomPlatform?: { name?: string };
  androidBridge?: unknown;
  webkit?: { messageHandlers?: { bridge?: unknown } };
};

function quiet(run: () => Promise<unknown>) {
  void run().catch(() => undefined);
}

// Implements: REQ-CAP-04
export function isNativeShell(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as NativeCapacitorWindow;

  if (typeof win.Capacitor?.isNativePlatform === "function") {
    return win.Capacitor.isNativePlatform();
  }

  if (win.CapacitorCustomPlatform?.name) {
    return win.CapacitorCustomPlatform.name !== "web";
  }

  return Boolean(win.androidBridge || win.webkit?.messageHandlers?.bridge);
}

function subscribeViewport(onChange: () => void) {
  if (isNativeShell()) return () => undefined;
  const query = window.matchMedia(MOBILE_VIEWPORT);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

// Implements: REQ-CAP-04
export function useIsMobileApp() {
  return useSyncExternalStore(
    subscribeViewport,
    () => isNativeShell() || window.matchMedia(MOBILE_VIEWPORT).matches,
    () => false
  );
}

// Implements: REQ-CAP-06
export function hapticTap() {
  if (!isNativeShell()) return;
  quiet(async () => {
    const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
    await Haptics.impact({ style: ImpactStyle.Light });
  });
}

let overlayConfigured = false;

// Implements: REQ-CAP-07
export function useStatusBar(tone: "hero" | "canvas") {
  useEffect(() => {
    if (!isNativeShell()) return;
    const hero = tone === "hero";
    quiet(async () => {
      const { StatusBar, Style } = await import("@capacitor/status-bar");

      if (!overlayConfigured) {
        overlayConfigured = true;
        await StatusBar.setOverlaysWebView({ overlay: false });
      }

      await Promise.all([
        StatusBar.setBackgroundColor({ color: hero ? "#002b5c" : "#f4f6f9" }),
        StatusBar.setStyle({ style: hero ? Style.Dark : Style.Light }),
      ]);
    });
  }, [tone]);
}

// Implements: REQ-CAP-15
export function isExternalUrl(href: string, origin = "https://ceoubb.com") {
  let url: URL;

  try {
    url = new URL(href, origin);
  } catch {
    return false;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  return !APP_HOSTS.has(url.hostname);
}

// Implements: REQ-CAP-15
export function openExternal(href: string) {
  if (!isNativeShell()) return false;
  quiet(async () => {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url: href });
  });
  return true;
}

// Implements: REQ-CAP-15
export function useExternalLinks() {
  useEffect(() => {
    if (!isNativeShell()) return;
    const intercept = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      const href = anchor?.getAttribute("href");

      if (!href || !isExternalUrl(href, window.location.origin)) return;
      event.preventDefault();
      openExternal(new URL(href, window.location.origin).toString());
    };
    document.addEventListener("click", intercept);
    return () => document.removeEventListener("click", intercept);
  }, []);
}

function subscribeHardwareBack(onPress: () => void): () => void {
  let cancelled = false;
  let removeHandle: (() => Promise<void>) | null = null;

  quiet(async () => {
    const { App } = await import("@capacitor/app");

    if (cancelled) return;
    const handle = await App.addListener("backButton", onPress);

    if (cancelled) {
      await handle.remove();
      return;
    }

    removeHandle = () => handle.remove();
  });

  return () => {
    cancelled = true;
    if (removeHandle) quiet(removeHandle);
  };
}

// Implements: REQ-CAP-15
export function useHardwareBack(onBack: () => boolean): void {
  const handler = useRef(onBack);

  useEffect(() => {
    handler.current = onBack;
  }, [onBack]);

  useEffect(() => {
    if (!isNativeShell()) return;
    const unsubscribe = subscribeHardwareBack(() => {
      if (handler.current()) return;
      quiet(async () => {
        const { App } = await import("@capacitor/app");
        await App.minimizeApp();
      });
    });

    return () => {
      unsubscribe();
    };
  }, []);
}

function subscribeAppState(onStateChange: (isActive: boolean) => void): () => void {
  if (!isNativeShell()) return () => undefined;
  let cancelled = false;
  let removeHandle: (() => Promise<void>) | null = null;

  quiet(async () => {
    const { App } = await import("@capacitor/app");

    if (cancelled) return;
    const handle = await App.addListener("appStateChange", ({ isActive }) => {
      onStateChange(isActive);
    });

    if (cancelled) {
      await handle.remove();
      return;
    }

    removeHandle = () => handle.remove();
  });

  return () => {
    cancelled = true;
    if (removeHandle) quiet(removeHandle);
  };
}

// Implements: REQ-CAP-16
export function useAppVisibility(): boolean {
  const [isActive, setIsActive] = useState<boolean>(() =>
    typeof document !== "undefined" ? document.visibilityState === "visible" : true
  );

  useEffect(() => {
    if (typeof document === "undefined") return;

    let isMounted = true;

    const handleVisibilityChange = () => {
      if (isMounted) {
        setIsActive(document.visibilityState === "visible");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    const unsubscribeNative = subscribeAppState((appActive) => {
      if (isMounted) {
        setIsActive(appActive);
      }
    });

    return () => {
      isMounted = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      unsubscribeNative();
    };
  }, []);

  return isActive;
}
