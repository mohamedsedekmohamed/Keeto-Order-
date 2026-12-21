"use client";

import { useEffect, useState } from "react";

export type ServiceModule = "delivery" | "takeaway" | "dine_in";

export interface FulfillmentState {
  serviceModule: ServiceModule | null;
  branchId: string | null;
  addressId: string | null;
}

export const FULFILLMENT_EVENT = "fulfillment-session-changed";

const MODE_KEY = "fulfillment_mode";
const BRANCH_KEY = "fulfillment_branch_id";
const ADDRESS_KEY = "fulfillment_address_id";

const EMPTY_FULFILLMENT: FulfillmentState = {
  serviceModule: null,
  branchId: null,
  addressId: null,
};

function isServiceModule(value: unknown): value is ServiceModule {
  return value === "delivery" || value === "takeaway" || value === "dine_in";
}

function cleanId(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getChoiceKey(slug?: string | null): string | null {
  const cleanSlug = typeof slug === "string" ? slug.trim() : "";
  return cleanSlug ? `fulfillment_choice_${cleanSlug}` : null;
}

export function getFulfillment(slug?: string | null): FulfillmentState {
  if (typeof window === "undefined") {
    return EMPTY_FULFILLMENT;
  }

  const rawMode = sessionStorage.getItem(MODE_KEY);
  const rawBranchId = cleanId(sessionStorage.getItem(BRANCH_KEY));
  const rawAddressId = cleanId(sessionStorage.getItem(ADDRESS_KEY));

  if (isServiceModule(rawMode)) {
    if (rawMode === "delivery") {
      return {
        serviceModule: "delivery",
        branchId: null,
        addressId: rawAddressId,
      };
    }
    return {
      serviceModule: rawMode,
      branchId: rawBranchId,
      addressId: null,
    };
  }

  const choiceKey = getChoiceKey(slug);
  if (choiceKey) {
    try {
      const rawChoice = sessionStorage.getItem(choiceKey);
      if (rawChoice) {
        const parsed = JSON.parse(rawChoice);
        const mode = parsed?.mode;
        const id = cleanId(parsed?.id);
        if (isServiceModule(mode) && id) {
          return mode === "delivery"
            ? { serviceModule: "delivery", branchId: null, addressId: id }
            : { serviceModule: mode, branchId: id, addressId: null };
        }
      }
    } catch {
      // ignore malformed legacy value
    }
  }

  if (rawBranchId) {
    return { serviceModule: "takeaway", branchId: rawBranchId, addressId: null };
  }
  if (rawAddressId) {
    return { serviceModule: "delivery", branchId: null, addressId: rawAddressId };
  }

  return EMPTY_FULFILLMENT;
}

export function setFulfillment(
  slug: string | null | undefined,
  next: {
    serviceModule: ServiceModule;
    branchId?: string | null;
    addressId?: string | null;
  },
): void {
  if (typeof window === "undefined") return;

  const { serviceModule } = next;
  const branchId = cleanId(next.branchId);
  const addressId = cleanId(next.addressId);
  const choiceKey = getChoiceKey(slug);

  sessionStorage.setItem(MODE_KEY, serviceModule);

  if (serviceModule === "delivery") {
    sessionStorage.removeItem(BRANCH_KEY);
    if (addressId) {
      sessionStorage.setItem(ADDRESS_KEY, addressId);
      if (choiceKey) {
        sessionStorage.setItem(
          choiceKey,
          JSON.stringify({ mode: "delivery", id: addressId }),
        );
      }
    } else {
      sessionStorage.removeItem(ADDRESS_KEY);
      if (choiceKey) sessionStorage.removeItem(choiceKey);
    }
  } else {
    sessionStorage.removeItem(ADDRESS_KEY);
    if (branchId) {
      sessionStorage.setItem(BRANCH_KEY, branchId);
      if (choiceKey) {
        sessionStorage.setItem(
          choiceKey,
          JSON.stringify({ mode: serviceModule, id: branchId }),
        );
      }
    } else {
      sessionStorage.removeItem(BRANCH_KEY);
      if (choiceKey) sessionStorage.removeItem(choiceKey);
    }
  }

  window.dispatchEvent(new Event(FULFILLMENT_EVENT));
}

export function clearFulfillment(slug?: string | null): void {
  if (typeof window === "undefined") return;

  sessionStorage.removeItem(MODE_KEY);
  sessionStorage.removeItem(BRANCH_KEY);
  sessionStorage.removeItem(ADDRESS_KEY);

  const choiceKey = getChoiceKey(slug);
  if (choiceKey) {
    sessionStorage.removeItem(choiceKey);
  }

  window.dispatchEvent(new Event(FULFILLMENT_EVENT));
}

/**
 * Enforces the ID rule for query params:
 * - delivery: serviceModule=delivery + addressId only (never branchId)
 * - takeaway / dine_in: serviceModule + branchId
 * - skips unset/empty values
 */
export function appendFulfillmentParams(
  params: URLSearchParams,
  fulfillment: FulfillmentState,
): URLSearchParams {
  if (!fulfillment.serviceModule) return params;

  params.set("serviceModule", fulfillment.serviceModule);
  if (fulfillment.serviceModule === "delivery") {
    const addressId = cleanId(fulfillment.addressId);
    if (addressId) params.set("addressId", addressId);
  } else {
    const branchId = cleanId(fulfillment.branchId);
    if (branchId) params.set("branchId", branchId);
  }

  return params;
}

export function buildFulfillmentQuery(fulfillment: FulfillmentState): string {
  const params = appendFulfillmentParams(new URLSearchParams(), fulfillment);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/**
 * Enforces the ID rule for POST /api/user/cart request bodies.
 */
export function getFulfillmentBody(fulfillment: FulfillmentState): {
  serviceModule?: ServiceModule;
  branchId?: string;
  addressId?: string;
} {
  if (!fulfillment.serviceModule) return {};

  if (fulfillment.serviceModule === "delivery") {
    const addressId = cleanId(fulfillment.addressId);
    return {
      serviceModule: "delivery",
      ...(addressId ? { addressId } : {}),
    };
  }

  const branchId = cleanId(fulfillment.branchId);
  return {
    serviceModule: fulfillment.serviceModule,
    ...(branchId ? { branchId } : {}),
  };
}

function isSameFulfillment(a: FulfillmentState, b: FulfillmentState): boolean {
  return (
    a.serviceModule === b.serviceModule &&
    a.branchId === b.branchId &&
    a.addressId === b.addressId
  );
}

export function useFulfillment(slug?: string | null): FulfillmentState {
  const [fulfillment, setFulfillmentState] = useState<FulfillmentState>(() =>
    getFulfillment(slug),
  );

  useEffect(() => {
    const sync = () => {
      const next = getFulfillment(slug);
      setFulfillmentState((prev) => (isSameFulfillment(prev, next) ? prev : next));
    };

    sync();
    window.addEventListener(FULFILLMENT_EVENT, sync);
    window.addEventListener("storage", sync);

    return () => {
      window.removeEventListener(FULFILLMENT_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [slug]);

  return fulfillment;
}
