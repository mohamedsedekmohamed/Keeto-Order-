"use client";

import RestaurantCard, {
  getLinkAction,
  LinkAction,
  PromoCodeLinkData,
} from "@/components/UI/RestaurantCard";
import PromoCodePopup from "@/components/UI/PromoCodePopup";
import RestaurantHeader from "@/components/UI/RestaurantHeader";
import RestaurantItms from "@/components/UI/RestaurantItms";
import RestaurantOffers from "@/components/UI/Restaurantoffers";
import RestaurantBundles from "@/components/UI/RestaurantBundles";
import Link from "next/link";
import { Lock, ShoppingBasket, X } from "lucide-react";
import { motion } from "framer-motion";
import { FaApple, FaGooglePlay } from "react-icons/fa";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import {
  useRestaurant,
  useMenu,
  useRestaurantSettings,
} from "@/context/RestaurantContext";
import { useParams, useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { useEffect, useRef, useState } from "react";
import { setCartItems, type CartItem } from "@/redux/cartSlice";
import { useToken } from "@/context/TokenContext";
import { useTenant } from "@/context/TenantContext";
import { setRestaurantId } from "@/context/Restaurantid";
import useGet, { getSharedRequest } from "@/app/hooks/useGet";
import { appendFulfillmentParams, getFulfillment } from "@/lib/fulfillment";
import { AnimatePresence } from "framer-motion";

import LogoNav from "@/components/LogoNav";
import NewKeetaLogo from "@/public/PicWhite.jpeg";
import FulfillmentSelectDialog, {
  getFulfillmentFromSession,
} from "@/components/UI/FulfillmentSelectDialog";
import MetaPixel from "@/components/MetaPixel";
import { normalizeLang, localizedField, toImageSrc } from "@/lib/Localization";

// ─────────────────────────────────────────────
// Restaurant Promo Popup
// GET /api/user/popup/{restaurantId} — shown once per browser session per
// restaurant. Uses sessionStorage (not localStorage) so it reappears on a
// fresh visit/tab but never twice within the same session once dismissed.
// ─────────────────────────────────────────────

interface RestaurantPopup {
  id: string;
  Title: string;
  TitleAr: string;
  TitleFr: string;
  description: string;
  descriptionAr: string;
  descriptionFr: string;
  image: string;
  imageAr: string;
  imageFr: string;
  type: string;
  startDate: string;
  endDate: string;
  // "link" | "subcategory" | "product" | "discount" (or null)
  linkType: string | null;
  link: string | null;
  linkData: {
    id: string;
    name?: string;
    nameAr?: string;
    nameFr?: string;
    image?: string | null;
    status?: string;
  } | null;
}

interface PopupApiResponse {
  success: boolean;
  data: {
    message: string;
    data: RestaurantPopup[];
  };
}

interface CartApiResponse {
  data?: {
    data?: CartItem[] | { items?: CartItem[] };
  };
}

// Which section a popup/slider link asks the page to scroll to.
type FocusTarget =
  | { type: "subcategory" | "product"; id: string }
  | { type: "discount"; id: string };

export default function Restaurant() {
  const params = useParams();
  const router = useRouter();
  const { t, language } = useLanguage();
  const isRTL = language === "العربية";
  const dispatch = useAppDispatch();
  const { tenant, buildLink } = useTenant();
  const restaurantName = (params?.slug as string) || tenant?.slug || "";
  const basePath = `/home/restaurants/${restaurantName}`;
  const { getToken, isReady } = useToken();
  const token = getToken(restaurantName);
  const cartItems = useAppSelector((state: any) => state.cart.items);
  const getOrderSource = () => {
    if (typeof window !== "undefined") {
      return (
        localStorage.getItem(`login_source_${restaurantName}`) ||
        "online_order_web"
      );
    }
    return "online_order_web";
  };

  // Local state to track dynamic cart animation burst
  const [isAnimate, setIsAnimate] = useState(false);

  // Tracks which restaurant is *currently* being viewed, read at the
  // moment a cart response comes back — not at the moment the request
  // was fired. Without this, switching restaurants quickly can let a
  // slow response for the restaurant you already left resolve *after*
  // the new restaurant's (faster) response, silently overwriting the
  // correct cart with stale data. Every dispatch checks this ref first
  // and drops the response if it's no longer for the active restaurant.
  const activeRestaurantRef = useRef(restaurantName);
  activeRestaurantRef.current = restaurantName;

  const fetchCart = async () => {
    const requestedFor = restaurantName;
    try {
      const cartQs = new URLSearchParams();
      cartQs.set("orderSource", getOrderSource());
      appendFulfillmentParams(cartQs, getFulfillment(requestedFor));
      const res = await getSharedRequest<CartApiResponse>(
        `/api/user/cart?${cartQs.toString()}`,
        getToken(requestedFor),
        { noStore: true },
      );
      if (activeRestaurantRef.current !== requestedFor) return; // stale response, ignore
      const cartPayload = res?.data?.data?.data;
      const cartItems: CartItem[] | undefined = Array.isArray(cartPayload)
        ? cartPayload
        : cartPayload?.items;
      if (Array.isArray(cartItems)) {
        dispatch(setCartItems(cartItems));
      } else {
        console.error("Unexpected cart response: expected an items array");
      }
    } catch (err) {
      if (activeRestaurantRef.current !== requestedFor) return; // stale error, ignore
      console.error("Error fetching cart:", err);
    }
  };

  useEffect(() => {
    if (!isReady) return;
    const token = getToken(restaurantName);
    if (!token) {
      // No token for this restaurant (e.g. never signed in here) — clear
      // out whatever cart was left over from a previously viewed
      // restaurant so the button doesn't show a stale count.
      dispatch(setCartItems([]));
      return;
    }
    fetchCart();
    // restaurantName must be a dependency: this component instance is
    // reused across client-side navigations between
    // /home/restaurants/[slug] pages, so without it this effect only
    // ever runs once (when isReady first flips true) and never refetches
    // when the user navigates to a different restaurant's page.
  }, [isReady, restaurantName]);

  const { restaurant, isLoading: restaurantLoading } = useRestaurant();
  const { menu, isLoading: menuLoading } = useMenu();
  const {
    firstColor,
    textFirstColor,
    productView,
    instantOrder,
    metaPixelId,
    isLoading: settingsLoading,
  } = useRestaurantSettings();

  useEffect(() => {
    if (!settingsLoading && !instantOrder) {
      router.replace(basePath);
    }
  }, [basePath, instantOrder, router, settingsLoading]);

  const [showFulfillmentDialog, setShowFulfillmentDialog] = useState(false);

  useEffect(() => {
    if (!token || productView !== "select") return;

    const { mode } = getFulfillmentFromSession();
    if (!mode) {
      setShowFulfillmentDialog(true);
    }
  }, [token, productView]);

  const handleFulfillmentConfirm = () => {
    setShowFulfillmentDialog(false);
  };

  // Active promo popup for this restaurant. Skips the request until we
  // actually have a restaurant id to avoid firing on "/api/user/popup/undefined".
  const { data: popupResponse } = useGet(
    restaurant?.id ? `/api/user/popup/${restaurant.id}?source=home_web` : null,
  ) as { data: PopupApiResponse | null };

  const activePopup: RestaurantPopup | null =
    popupResponse?.data?.data?.[0] ?? null;

  const [showPromoPopup, setShowPromoPopup] = useState(false);
  const [dismissedDownloadRestaurantId, setDismissedDownloadRestaurantId] =
    useState<string | null>(null);
  const showDownloadPopup =
    Boolean(restaurant?.id) &&
    dismissedDownloadRestaurantId !== restaurant?.id &&
    Boolean(restaurant?.iosApp || restaurant?.androidApp);

  const handleCloseDownloadPopup = () => {
    if (restaurant?.id) {
      setDismissedDownloadRestaurantId(restaurant.id);
    }
  };

  // Asks RestaurantItms / RestaurantOffers to scroll to a subcategory,
  // product or discount
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  const [activePromoCode, setActivePromoCode] =
    useState<PromoCodeLinkData | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !activePopup) return;
    const dismissedKey = `promo_popup_dismissed_${activePopup.id}`;
    const alreadyDismissed = sessionStorage.getItem(dismissedKey);
    if (!alreadyDismissed) {
      setShowPromoPopup(true);
    }
  }, [activePopup?.id]);

  const handleClosePromoPopup = () => {
    if (activePopup && typeof window !== "undefined") {
      sessionStorage.setItem(`promo_popup_dismissed_${activePopup.id}`, "1");
    }
    setShowPromoPopup(false);
  };

  const popupAction = activePopup ? getLinkAction(activePopup) : null;

  // Shared by the promo popup and the slider (RestaurantCard).
  const handleLinkAction = (action: LinkAction) => {
    if (action.kind === "link") {
      window.location.assign(action.href); // same tab
      return;
    }
    if (action.kind === "promocode") {
      setActivePromoCode(action.promo);
      return;
    }
    // subcategory / product → RestaurantItms, discount → RestaurantOffers
    setFocusTarget({ type: action.type, id: action.id });
  };

  const handlePopupImageClick = () => {
    if (!popupAction) return;
    handleClosePromoPopup();
    handleLinkAction(popupAction);
  };

  const lang = normalizeLang(language);
  const popupTitle = activePopup
    ? localizedField(activePopup, "Title", lang)
    : "";
  const popupDescription = activePopup
    ? localizedField(activePopup, "description", lang)
    : "";
  const popupImage = activePopup
    ? toImageSrc(localizedField(activePopup, "image", lang))
    : "";

  // ✅ Extract the actual items array safely, handling both direct arrays and nested cart objects
  const rawItemsArray = Array.isArray(cartItems)
    ? cartItems
    : Array.isArray(cartItems?.cartItems)
      ? cartItems.cartItems
      : Array.isArray(cartItems?.items)
        ? cartItems.items
        : [];

  // 🔒 /api/user/cart returns the user's cart across ALL restaurants (each
  // item is tagged with its own restaurantId/restaurantName — see
  // CartItem in cartSlice.ts). The button on this page must only reflect
  // items belonging to the restaurant currently being viewed, so filter
  // by restaurant.id before counting. Without this, the badge sums the
  // user's entire cross-restaurant cart and looks "stuck" when switching
  // restaurants, since the underlying array doesn't change — only which
  // slice of it is relevant does.
  const actualItemsArray = restaurant?.id
    ? rawItemsArray.filter((item: any) => item?.restaurantId === restaurant.id)
    : [];

  // ✅ عدد المنتجات المختلفة فى السلة (صفوف السلة) — مش مجموع الكميات، عشان
  // لو أضفت نفس المنتج تانى بيزود quantity بس مش بيضيف صف جديد، فالرقم على
  // الزرار مايتغيّرش.
  const totalItems = actualItemsArray.length;

  // Trigger pop & pulse feedback ripple whenever item counter updates upward
  useEffect(() => {
    if (totalItems > 0) {
      setIsAnimate(true);
      const timer = setTimeout(() => setIsAnimate(false), 600); // Animation duration match window
      return () => clearTimeout(timer);
    }
  }, [totalItems]);

  // Persist this restaurant's real DB id (UUID), keyed by its slug — so
  // other pages (profile, checkout, etc.) can look it up via the same
  // slug without re-fetching the whole restaurant payload. Keying by slug
  // matters here: a different restaurant visited later must not overwrite
  // this one's stored id.
  useEffect(() => {
    if (restaurant?.id) {
      setRestaurantId(restaurantName, restaurant.id);
    }
  }, [restaurant?.id, restaurantName]);

  if (restaurantLoading || menuLoading || !isReady || settingsLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen text-yellow-500 bg-white dark:bg-black">
        {t("loading")}
      </div>
    );
  }

  if (!instantOrder) return null;

  if (!restaurant) {
    return <div className="p-8 text-center">{t("no-restaurant")}</div>;
  }

  return (
    <div className="relative w-full min-h-screen pb-24 font-sans bg-white dark:bg-black">
      <MetaPixel key={restaurant.id} pixelId={metaPixelId} />
      <AnimatePresence>
        {showFulfillmentDialog && restaurant?.id && (
          <FulfillmentSelectDialog
            restaurantId={restaurant.id}
            firstColor={firstColor}
            textFirstColor={textFirstColor}
            onConfirm={handleFulfillmentConfirm}
          />
        )}
      </AnimatePresence>

      {/* <LogoNav logo={NewKeetaLogo} /> */}
      <RestaurantHeader cover={restaurant.cover} />
      <RestaurantCard restaurant={restaurant} onLinkAction={handleLinkAction} />

      {/* Offers — sits directly under the slider/info card, above the
          menu. RestaurantCard overlaps the bottom of the slider (negative
          top margin), so the offers section has to come after it rather
          than between it and the header, or it gets covered by the card.
          Follows the restaurant's own colors (firstColor / textFirstColor)
          same as the rest of the page. Renders nothing when the
          restaurant has no active offers. */}
      <RestaurantOffers
        restaurantId={restaurant?.id ?? ""}
        firstColor={firstColor}
        textFirstColor={textFirstColor}
        onCartUpdated={fetchCart}
        focusTarget={focusTarget?.type === "discount" ? focusTarget : null}
      />

      <RestaurantBundles
        restaurantId={restaurant?.id ?? ""}
        firstColor={firstColor}
        textFirstColor={textFirstColor}
        onCartUpdated={fetchCart}
      />

      <RestaurantItms
        menu={menu ?? []}
        restaurantId={restaurant?.id ?? ""}
        onCartUpdated={fetchCart}
        focusTarget={
          focusTarget && focusTarget.type !== "discount" ? focusTarget : null
        }
      />

      {/* زر السلة العائم المطور مع مؤثرات إضافة ذكية */}
      {token && (
        <Link
          href={buildLink("order", restaurantName)}
          className={`fixed bottom-8 left-8 z-[90] flex items-center gap-3 bg-yellow-400 hover:bg-yellow-500 text-zinc-900 px-6 py-4 rounded-2xl shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 group select-none
            ${
              isAnimate
                ? "scale-110 shadow-yellow-400/60 ring-4 ring-yellow-400/30 animate-none"
                : "shadow-yellow-400/20"
            }`}
        >
          {/* Expanding Flash Pulse Ripple */}
          {isAnimate && (
            <span className="absolute inset-0 pointer-events-none rounded-2xl bg-yellow-400/40 animate-ping" />
          )}

          <div className="relative">
            <ShoppingBasket
              size={24}
              className={`transition-transform duration-300 
                ${isAnimate ? "scale-125 rotate-12 text-zinc-950" : "group-hover:translate-y-[-2px]"}`}
            />

            {totalItems > 0 && (
              <span
                className={`absolute -top-2 -right-2 bg-zinc-900 text-white text-[10px] font-black w-5 h-5 flex items-center justify-center rounded-full border-2 border-yellow-400 transition-all duration-300 tabular-nums
                  ${isAnimate ? "scale-125 bg-red-500 border-white" : "scale-100"}`}
              >
                {totalItems}
              </span>
            )}
          </div>

          <span className="text-lg font-black tracking-tight">
            {t("view-cart")}
          </span>
        </Link>
      )}

      {/* Restaurant promo popup — shown once per session, dismissible */}
      {showPromoPopup && activePopup && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={handleClosePromoPopup}
        >
          <div
            className="relative w-full max-w-sm overflow-hidden bg-white shadow-2xl dark:bg-zinc-900 rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={handleClosePromoPopup}
              aria-label={t("close") || "Close"}
              className="absolute z-10 flex items-center justify-center w-8 h-8 text-white transition-colors rounded-full top-3 right-3 bg-black/40 hover:bg-black/60"
            >
              <X size={18} />
            </button>

            {popupImage &&
              (popupAction ? (
                <button
                  type="button"
                  onClick={handlePopupImageClick}
                  className="block w-full cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={popupImage}
                    alt={popupTitle}
                    className="object-cover w-full h-48"
                  />
                </button>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={popupImage}
                  alt={popupTitle}
                  className="object-cover w-full h-48"
                />
              ))}

            <div className="p-6">
              <h3
                className="mb-2 text-xl font-black text-zinc-900 dark:text-white"
                style={{ color: firstColor || undefined }}
              >
                {popupTitle}
              </h3>
              {popupDescription && (
                <p className="mb-6 text-sm text-gray-600 dark:text-zinc-400">
                  {popupDescription}
                </p>
              )}

              <button
                onClick={handleClosePromoPopup}
                className="w-full py-3 text-sm font-bold transition-all rounded-xl active:scale-95"
                style={{
                  backgroundColor: firstColor || "#facc15",
                  color: textFirstColor || "#111827",
                }}
              >
                {t("gotIt") || "Got it"}
              </button>
            </div>
          </div>
        </div>
      )}

      {activePromoCode && (
        <PromoCodePopup
          promo={activePromoCode}
          restaurantName={
            localizedField(restaurant, "name", lang) || restaurant.name
          }
          restaurantLogo={restaurant.logo}
          primaryColor={firstColor}
          primaryTextColor={textFirstColor}
          onClose={() => setActivePromoCode(null)}
        />
      )}

      <AnimatePresence>
        {showDownloadPopup && restaurant && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={handleCloseDownloadPopup}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="download-app-title"
              onClick={(event) => event.stopPropagation()}
              className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-zinc-900"
            >
              <button
                type="button"
                onClick={handleCloseDownloadPopup}
                aria-label={t("close")}
                className="absolute right-4 top-4 rounded-full p-1 hover:bg-gray-100 dark:hover:bg-zinc-800"
              >
                <X size={20} className="dark:text-white" />
              </button>
              <h2
                id="download-app-title"
                className="mb-4 pr-8 text-center text-lg font-bold text-gray-900 dark:text-white"
              >
                {t("downloadApplicationFor")}{" "}
                {isRTL ? restaurant.nameAr : restaurant.name}
              </h2>
              {restaurant.logo && (
                <div className="mb-6 flex justify-center">
                  <img
                    src={restaurant.logo}
                    alt={restaurant.name}
                    className="h-36 w-36 rounded-3xl border border-gray-100 bg-white object-contain p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                {restaurant.iosApp ? (
                  <a
                    href={restaurant.iosApp}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleCloseDownloadPopup}
                    className="flex items-center justify-center gap-2 rounded-2xl bg-black py-4 text-white shadow-lg transition-colors hover:bg-zinc-800"
                  >
                    <FaApple className="h-6 w-6" />
                    <div className="flex flex-col items-start leading-tight">
                      <span className="text-[10px] opacity-70">
                        {t("downloadOn")}
                      </span>
                      <span className="text-sm font-bold">{t("appStore")}</span>
                    </div>
                  </a>
                ) : (
                  <div className="relative flex cursor-not-allowed select-none items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-gray-100 py-4 text-gray-400 opacity-60 dark:border-zinc-800/50 dark:bg-zinc-800/40">
                    <FaApple className="h-6 w-6 opacity-40" />
                    <div className="flex flex-col items-start leading-tight">
                      <span className="text-[10px] opacity-70">
                        {t("downloadOn")}
                      </span>
                      <span className="text-sm font-bold">{t("appStore")}</span>
                    </div>
                    <Lock className="absolute right-2.5 top-2.5 h-3.5 w-3.5 text-gray-400 dark:text-zinc-500" />
                  </div>
                )}
                {restaurant.androidApp ? (
                  <a
                    href={restaurant.androidApp}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleCloseDownloadPopup}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white py-4 shadow-sm transition-colors hover:bg-gray-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                  >
                    <FaGooglePlay className="h-5 w-5 text-green-500" />
                    <div className="flex flex-col items-start leading-tight">
                      <span className="text-[10px] text-gray-500">
                        {t("getItOn")}
                      </span>
                      <span className="text-sm font-bold dark:text-zinc-300">
                        {t("googlePlay")}
                      </span>
                    </div>
                  </a>
                ) : (
                  <div className="relative flex cursor-not-allowed select-none items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-gray-100 py-4 text-gray-400 opacity-60 dark:border-zinc-800/50 dark:bg-zinc-800/40 dark:text-zinc-500">
                    <FaGooglePlay className="h-5 w-5 opacity-40 grayscale" />
                    <div className="flex flex-col items-start leading-tight">
                      <span className="text-[10px] opacity-70">
                        {t("getItOn")}
                      </span>
                      <span className="text-sm font-bold">
                        {t("googlePlay")}
                      </span>
                    </div>
                    <Lock className="absolute right-2.5 top-2.5 h-3.5 w-3.5 text-gray-400 dark:text-zinc-500" />
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
