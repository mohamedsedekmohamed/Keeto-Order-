"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { normalizeLang } from "@/lib/Localization";
import type { PromoCodeLinkData } from "./RestaurantCard";

interface PromoCodePopupProps {
  promo: PromoCodeLinkData;
  restaurantName: string;
  restaurantLogo?: string | null;
  primaryColor?: string | null;
  primaryTextColor?: string | null;
  onClose: () => void;
}

export default function PromoCodePopup({
  promo,
  restaurantName,
  restaurantLogo,
  primaryColor,
  primaryTextColor,
  onClose,
}: PromoCodePopupProps) {
  const { language } = useLanguage();
  const lang = normalizeLang(language);
  const isRTL = lang === "ar";

  const [status, setStatus] = useState<{
    kind: "idle" | "copied" | "failed";
    text: string;
  }>({ kind: "idle", text: "" });

  const bgColor = primaryColor?.trim() || "#b51f2b";
  const btnTextColor = primaryTextColor?.trim() || "#ffffff";
  const code = promo.code?.trim() || "";

  const copyCode = useCallback(
    async (showErrorOnFail: boolean) => {
      if (!code) return;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(code);
        } else {
          const field = document.createElement("textarea");
          field.value = code;
          field.style.position = "fixed";
          field.style.opacity = "0";
          document.body.appendChild(field);
          field.select();
          const ok = document.execCommand("copy");
          field.remove();
          if (!ok) throw new Error("copy failed");
        }
        setStatus({
          kind: "copied",
          text:
            lang === "ar"
              ? "تم نسخ الكود بنجاح ✓ استخدمه عند إتمام الطلب"
              : lang === "fr"
                ? "Code copié avec succès ✓ Utilisez-le lors de la commande"
                : "Code copied successfully ✓ Use it at checkout",
        });
      } catch {
        if (showErrorOnFail) {
          setStatus({
            kind: "failed",
            text:
              lang === "ar"
                ? `اضغط مطولًا على الكود لنسخه: ${code}`
                : lang === "fr"
                  ? `Appuyez longuement sur le code pour le copier : ${code}`
                  : `Press and hold the code to copy: ${code}`,
          });
        }
      }
    },
    [code, lang],
  );

  // Try copying once when the popup opens; if the browser requires a tap, the button remains available.
  useEffect(() => {
    void copyCode(false);
  }, [copyCode]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const title =
    lang === "ar"
      ? "خصمك مستنيك 🎉"
      : lang === "fr"
        ? "Votre réduction vous attend 🎉"
        : "Your discount is waiting 🎉";

  const description =
    lang === "ar"
      ? `انسخ كود الخصم واستخدمه عند إتمام طلبك من ${restaurantName}.`
      : lang === "fr"
        ? `Copiez le code promo et utilisez-le lors de votre commande chez ${restaurantName}.`
        : `Copy the promo code and use it when placing your order from ${restaurantName}.`;

  const buttonLabel =
    lang === "ar"
      ? "انسخ كود الخصم"
      : lang === "fr"
        ? "Copier le code promo"
        : "Copy promo code";

  const termsLabel =
    lang === "ar"
      ? "الكود صالح وفق شروط ومدة العرض."
      : lang === "fr"
        ? "Le code est valable selon les conditions et la durée de l'offre."
        : "Code is valid subject to offer terms and duration.";

  const formattedExpiry = promo.endDate
    ? (() => {
        const d = new Date(promo.endDate);
        if (Number.isNaN(d.getTime())) return null;
        return d.toLocaleDateString(
          lang === "ar" ? "ar-EG" : lang === "fr" ? "fr-FR" : "en-US",
          { year: "numeric", month: "short", day: "numeric" },
        );
      })()
    : null;

  return (
    <div
      dir={isRTL ? "rtl" : "ltr"}
      className="fixed inset-0 z-[120] flex items-center justify-center p-[22px] backdrop-blur-sm"
      style={{
        background: `linear-gradient(145deg, ${bgColor}cc, rgba(0, 0, 0, 0.72))`,
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="promo-code-popup-title"
        onClick={(event) => event.stopPropagation()}
        className="relative w-full max-w-[430px] rounded-[24px] bg-white px-6 py-[30px] text-center text-[#282323] dark:bg-zinc-900 dark:text-zinc-100"
        style={{ boxShadow: "0 18px 55px rgba(0, 0, 0, 0.35)" }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === "ar" ? "إغلاق" : lang === "fr" ? "Fermer" : "Close"}
          className={`absolute top-4 ${
            isRTL ? "left-4" : "right-4"
          } flex h-8 w-8 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 dark:text-zinc-400 dark:hover:bg-zinc-800`}
        >
          <X size={18} />
        </button>

        {restaurantLogo && (
          <img
            src={restaurantLogo}
            alt={restaurantName}
            className="mx-auto mb-2.5 h-14 w-14 rounded-2xl border border-gray-100 bg-white object-contain p-1 shadow-sm dark:border-zinc-800"
          />
        )}

        <div
          className="mb-2.5 text-[27px] font-black leading-tight"
          style={{ color: bgColor }}
        >
          {restaurantName}
        </div>

        <h1
          id="promo-code-popup-title"
          className="my-2.5 text-[23px] font-bold leading-snug"
        >
          {title}
        </h1>

        <p className="mx-0 mb-5 mt-2 text-[15px] leading-[1.8] text-[#666] dark:text-zinc-400">
          {description}
        </p>

        <div
          dir="ltr"
          id="promo"
          className="my-[18px] select-all rounded-[14px] border-2 border-dashed border-[#e2b83e] bg-[#fff4d2] p-[17px] text-[27px] font-black tracking-[2px] text-[#282323]"
        >
          {code}
        </div>

        <button
          type="button"
          onClick={() => void copyCode(true)}
          className="w-full cursor-pointer rounded-[14px] border-0 px-5 py-4 text-[18px] font-extrabold transition active:scale-[0.98]"
          style={{
            backgroundColor: bgColor,
            color: btnTextColor,
          }}
        >
          {buttonLabel}
        </button>

        <div
          role="status"
          aria-live="polite"
          className={`mt-3.5 min-h-[28px] text-[14px] font-bold ${
            status.kind === "failed" ? "text-[#b51f2b] dark:text-red-400" : "text-[#23834a] dark:text-emerald-400"
          }`}
        >
          {status.text}
        </div>

        <small className="mt-[18px] block text-[12px] text-[#888] dark:text-zinc-400">
          {termsLabel}
          {formattedExpiry && (
            <>
              {" "}
              {lang === "ar"
                ? `(ساري حتى ${formattedExpiry})`
                : lang === "fr"
                  ? `(Valable jusqu'au ${formattedExpiry})`
                  : `(Valid until ${formattedExpiry})`}
            </>
          )}
        </small>
      </div>
    </div>
  );
}
