"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useRestaurantSettings } from "@/context/RestaurantSettingsContext";
import { normalizeMetaPixelId, trackMetaEvent } from "@/lib/metaPixel";

export default function MetaPixel({ pixelId }: { pixelId?: string | null }) {
  const { metaPixelId: contextPixelId } = useRestaurantSettings();
  const pathname = usePathname();
  const normalizedPixelId = normalizeMetaPixelId(
    pixelId !== undefined ? pixelId : contextPixelId,
  );
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!normalizedPixelId) return;
    const key = `${normalizedPixelId}:${pathname || ""}`;
    if (lastTrackedRef.current === key) return;
    lastTrackedRef.current = key;

    trackMetaEvent(normalizedPixelId, "PageView");
  }, [normalizedPixelId, pathname]);

  return null;
}
