/**
 * Cross-platform native capability abstraction layer.
 * Zero Capacitor dependencies are required today; at runtime this detects
 * whether the app runs inside a future Capacitor Android/iOS WebView bridge
 * or a standard browser, delegating cleanly without breaking SSR.
 */

export type RuntimePlatform =
  | "ssr"
  | "web"
  | "capacitor-android"
  | "capacitor-ios";

export type CapabilityPermissionState =
  | "granted"
  | "prompt"
  | "denied"
  | "unsupported";

interface CapacitorBridgeLike {
  getPlatform?: () => string;
  isNativePlatform?: () => boolean;
  Plugins?: {
    Browser?: { open?: (opts: { url: string }) => Promise<void> };
  };
}

function getCapacitorBridge(): CapacitorBridgeLike | null {
  if (typeof globalThis === "undefined") return null;
  const candidate = (globalThis as { Capacitor?: CapacitorBridgeLike })
    .Capacitor;
  return candidate ?? null;
}

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof window === "undefined") {
    return "ssr";
  }
  const cap = getCapacitorBridge();
  const platform = cap?.getPlatform?.();
  if (platform === "android") return "capacitor-android";
  if (platform === "ios") return "capacitor-ios";
  return "web";
}

export function isNativeCapacitor(): boolean {
  const platform = detectRuntimePlatform();
  return platform === "capacitor-android" || platform === "capacitor-ios";
}

/**
 * Opens signed storage URLs / receipts safely across Web browsers and Android WebView.
 * Uses Capacitor Browser plugin when available; falls back to `window.open` with same-tab fallback.
 */
export async function openExternalDocument(url: string): Promise<void> {
  if (typeof window === "undefined") return;

  const cap = getCapacitorBridge();
  if (cap?.Plugins?.Browser?.open) {
    await cap.Plugins.Browser.open({ url });
    return;
  }

  const popup = window.open(url, "_blank", "noopener,noreferrer");
  if (!popup && isNativeCapacitor()) {
    window.location.assign(url);
  }
}

/**
 * SSR- and restricted-WebView-safe draft storage adapter (e.g. exam offline answer buffer).
 */
export const storageAdapter = {
  getItem(key: string): string | null {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): boolean {
    if (typeof window === "undefined") return false;
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  removeItem(key: string): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage quota / security errors cleanly
    }
  },
};

export function getCameraSupportStatus(): {
  supported: boolean;
  requiresNativePluginOnAndroidExport: boolean;
} {
  if (typeof navigator === "undefined") {
    return { supported: false, requiresNativePluginOnAndroidExport: false };
  }
  return {
    supported: Boolean(navigator.mediaDevices?.getUserMedia),
    requiresNativePluginOnAndroidExport: isNativeCapacitor(),
  };
}

export async function queryNotificationSupport(): Promise<{
  supported: boolean;
  permission: CapabilityPermissionState;
}> {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return { supported: false, permission: "unsupported" };
  }
  const perm = Notification.permission;
  return {
    supported: true,
    permission: perm === "default" ? "prompt" : perm,
  };
}
