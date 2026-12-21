"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import { useParams } from "next/navigation";
import useGet from "@/app/hooks/useGet";
import {
  buildFulfillmentQuery,
  useFulfillment,
  type FulfillmentState,
} from "@/lib/fulfillment";

// ==========================================
// 1. الأنواع (Types & Interfaces)
// ==========================================
export interface Restaurant {
  id: string;
  name: string;
  nameAr: string;
  nameFr?: string;
  logo: string;
  cover: string;
  email?: string;
  address: string;
  addressAr: string;
  addressFr?: string;
  ownerPhone: string;
  callcenterphone?: string | null;
  ownerFirstName?: string;
  ownerLastName?: string;
  minDeliveryTime: string;
  maxDeliveryTime: string;
  deliveryTimeUnit?: string;
  status?: string;
  isFavorite?: boolean;
  lat?: string | null;
  lng?: string | null;
  iosApp?: string | null;
  androidApp?: string | null;
}

export interface VariationOption {
  id: string;
  name: string;
  nameAr: string;
  nameFr?: string;
  additionalPrice: string | number;
  price_mode?: string;
  weight_value?: string | number | null;
  addons?: Array<{
    id: string;
    name: string;
    nameAr?: string;
    price: string | number;
    status?: string;
    category?: {
      id: string;
      name: string;
      nameAr: string;
    };
  }>;
}

export interface Variation {
  id: string;
  name: string;
  nameAr: string;
  nameFr?: string;
  isRequired: boolean;
  selectionType: "single" | "multiple" | string;
  min: number | null;
  max: number | null;
  is_weight_group?: boolean;
  options: VariationOption[];
}

// ── The subcategory reference embedded inside each food item ──
// Matches: food.subcategory = { id, name, nameAr, nameFr } | null
export interface FoodSubCategoryRef {
  id: string;
  name: string;
  nameAr: string;
  nameFr?: string;
  order_level: number;
}

// ── The category reference embedded inside each food item ──
// Matches: food.category = { id, name, nameAr, nameFr }
export interface FoodCategoryRef {
  id: string;
  name: string;
  nameAr: string;
  nameFr?: string;
}

export interface AutoAcceptBranch {
  id: string;
  name?: string;
  serviceModules: string[];
}

export interface BranchContext {
  branchId?: string | null;
  serviceModule?: string | null;
  addressId?: string | null;
  [key: string]: unknown;
}

interface RestaurantAndMenuApiResponse {
  data?: {
    data?: {
      restaurant?: Restaurant | null;
      menu?: Menu | null;
      branchContext?: BranchContext | null;
    };
  };
}

// ── A single food item as returned by the API ──
// The API returns foods flat inside category.foods[],
// each food carries its own category + subcategory refs.
export interface MenuItem {
  id: string;
  name: string;
  nameAr: string;
  nameFr?: string;
  description: string;
  descriptionAr: string;
  descriptionFr?: string;
  price: string;
  hiddenprice?: boolean;
  // ── Discount fields (as returned by the API on each food) ──
  discountType?: "percentage" | "fixed" | string | null;
  discountValue?: number | string | null;
  discountPrice?: number | string | null;
  discountNote?: string | null;
  image: string;
  order_level?: number;
  sold_by?: string;
  weight_unit?: string | null;
  allow_custom_weight?: boolean;
  autoAcceptWeight?: boolean;
  autoAcceptBranches?: AutoAcceptBranch[];
  isFavorite?: boolean;
  variations: Variation[];
  // Embedded refs from the API response
  category?: FoodCategoryRef | null;
  subcategory?: FoodSubCategoryRef | null; // null when food has no sub-category
  addon?: unknown | null;
}

// ── API shape: category holds a flat foods[] array ──
// SubCategories do NOT come from the API directly;
// they are derived at runtime by grouping foods on food.subcategory.
export interface MenuCategory {
  id: string;
  name: string;
  nameAr: string;
  nameFr?: string;
  foods: MenuItem[]; // flat list — group by food.subcategory client-side
}

export type Menu = MenuCategory[];

// ==========================================
// 2. إنشاء الـ Contexts منفصلين
// ==========================================
const RestaurantContext = createContext<{
  restaurant: Restaurant | null;
  isLoading: boolean;
  isError: boolean;
}>({ restaurant: null, isLoading: true, isError: false });

const MenuContext = createContext<{
  menu: Menu | null;
  branchContext: BranchContext | null;
  isLoading: boolean;
  isError: boolean;
}>({ menu: null, branchContext: null, isLoading: true, isError: false });

// ==========================================
// 3. إنشاء Custom Hooks منفصلة لكل Context
// ==========================================
export const useRestaurant = () => useContext(RestaurantContext);
export const useMenu = () => useContext(MenuContext);

export function isAutoAcceptWeight(
  food: Pick<MenuItem, "autoAcceptBranches"> | null | undefined,
  branchContext: BranchContext | null | undefined,
  fulfillment?: FulfillmentState | null,
): boolean {
  if (!food) return false;
  const branchId = branchContext?.branchId || fulfillment?.branchId;
  const serviceModule =
    branchContext?.serviceModule || fulfillment?.serviceModule;
  if (!branchId || !serviceModule) {
    return false;
  }
  return (
    food.autoAcceptBranches?.some(
      (b) =>
        b.id === branchId &&
        Array.isArray(b.serviceModules) &&
        b.serviceModules.includes(serviceModule),
    ) ?? false
  );
}

import {
  useRestaurantSettings,
  useThemeSettings,
} from "./RestaurantSettingsContext";
import { setRestaurantId } from "./Restaurantid";
import { useTenant } from "./TenantContext";

export { useRestaurantSettings, useThemeSettings };

export default function RestaurantAndMenuProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const params = useParams();
  const restaurantId = params?.id as string;
  const restaurantSlug = params?.slug as string;

  const fulfillment = useFulfillment(restaurantSlug);
  const fulfillmentQuery = useMemo(
    () => buildFulfillmentQuery(fulfillment),
    [fulfillment],
  );

  const apiUrl = restaurantId
    ? `/api/user/home/restaurants/${restaurantId}${fulfillmentQuery}`
    : null;

  const { data, loading, error } = useGet<RestaurantAndMenuApiResponse>(apiUrl, {
    noStore: true,
  });

  const restaurant: Restaurant | null = data?.data?.data?.restaurant || null;
  const menu: Menu | null = data?.data?.data?.menu || null;
  const branchContext: BranchContext | null =
    data?.data?.data?.branchContext ?? null;

  useEffect(() => {
    if (restaurant?.id && typeof window !== "undefined") {
      sessionStorage.setItem("restaurantId", restaurant.id);
      if (restaurantSlug) {
        setRestaurantId(restaurantSlug, restaurant.id);
      }
    }
  }, [restaurant?.id, restaurantSlug]);

  return (
    <RestaurantContext.Provider
      value={{ restaurant, isLoading: loading || false, isError: !!error }}
    >
      <MenuContext.Provider
        value={{
          menu,
          branchContext,
          isLoading: loading || false,
          isError: !!error,
        }}
      >
        {children}
      </MenuContext.Provider>
    </RestaurantContext.Provider>
  );
}
