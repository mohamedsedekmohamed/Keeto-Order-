export interface FbqFunction {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: FbqFunction;
  loaded: boolean;
  version: string;
  disablePushState?: boolean;
}

declare global {
  interface Window {
    fbq?: FbqFunction;
    _fbq?: FbqFunction;
  }
}

const FBEVENTS_SCRIPT_ID = "meta-pixel-fbevents";
const FBEVENTS_SRC = "https://connect.facebook.net/en_US/fbevents.js";
const initializedPixels = new Set<string>();

export function normalizeMetaPixelId(pixelId?: string | null): string {
  if (typeof pixelId !== "string") return "";
  const trimmed = pixelId.trim();
  return /^\d+$/.test(trimmed) ? trimmed : "";
}

export function ensureMetaPixel(pixelId?: string | null): FbqFunction | null {
  if (typeof window === "undefined") return null;
  const normalizedId = normalizeMetaPixelId(pixelId);
  if (!normalizedId) return null;

  let fbq: FbqFunction;
  if (typeof window.fbq === "function") {
    fbq = window.fbq;
    fbq.disablePushState = true;
  } else {
    fbq = function (...args: unknown[]) {
      if (fbq.callMethod) {
        fbq.callMethod.apply(fbq, args);
      } else {
        fbq.queue.push(args);
      }
    } as FbqFunction;

    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    fbq.disablePushState = true;

    window.fbq = fbq;
    if (!window._fbq) {
      window._fbq = fbq;
    }

    if (!document.getElementById(FBEVENTS_SCRIPT_ID)) {
      const script = document.createElement("script");
      script.id = FBEVENTS_SCRIPT_ID;
      script.async = true;
      script.src = FBEVENTS_SRC;
      document.head.appendChild(script);
    }
  }

  if (!initializedPixels.has(normalizedId)) {
    fbq("init", normalizedId);
    initializedPixels.add(normalizedId);
  }

  return fbq;
}

export function trackMetaEvent(
  pixelId: string | null | undefined,
  eventName: string,
  params?: Record<string, unknown>,
  eventId?: string,
): void {
  const normalizedId = normalizeMetaPixelId(pixelId);
  if (!normalizedId) return;
  const fbq = ensureMetaPixel(normalizedId);
  if (!fbq) return;

  if (eventId) {
    fbq("trackSingle", normalizedId, eventName, params ?? {}, {
      eventID: eventId,
    });
  } else if (params) {
    fbq("trackSingle", normalizedId, eventName, params);
  } else {
    fbq("trackSingle", normalizedId, eventName);
  }
}
