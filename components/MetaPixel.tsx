"use client";

import Script from "next/script";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

const META_PIXEL_BOOTSTRAP = `
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
`;

export default function MetaPixel({ pixelId }: { pixelId: string }) {
  const normalizedPixelId = pixelId.trim();

  if (!/^\d+$/.test(normalizedPixelId)) return null;

  return (
    <>
      <Script
        id={`meta-pixel-${normalizedPixelId}`}
        strategy="afterInteractive"
        onReady={() => {
          window.fbq?.("init", normalizedPixelId);
          window.fbq?.("track", "PageView");
        }}
        dangerouslySetInnerHTML={{ __html: META_PIXEL_BOOTSTRAP }}
      />
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          height="1"
          width="1"
          alt=""
          style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${normalizedPixelId}&ev=PageView&noscript=1`}
        />
      </noscript>
    </>
  );
}
