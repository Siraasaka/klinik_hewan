"use client";

import Script from "next/script";
import { useEffect, useRef } from "react";

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/**
 * Widget Turnstile eksplisit. Token dikirim otomatis sebagai
 * `cf-turnstile-response` (input yang dibuat widget di dalam form).
 *
 * `resetSignal` berubah setiap kali server memberi hasil baru; token sekali
 * pakai harus di-reset agar pengunjung bisa mencoba lagi.
 */
export function Turnstile({
  action,
  onToken,
  resetSignal,
}: {
  action: string;
  onToken: (token: string) => void;
  resetSignal?: unknown;
}) {
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const mounted = useRef(false);

  function render() {
    if (!sitekey || !container.current || widgetId.current !== null || !window.turnstile) {
      return;
    }
    widgetId.current = window.turnstile.render(container.current, {
      sitekey,
      action,
      callback: onToken,
      "expired-callback": () => onToken(""),
      "error-callback": () => onToken(""),
    });
  }

  useEffect(() => {
    return () => {
      if (widgetId.current !== null && window.turnstile) {
        window.turnstile.remove(widgetId.current);
      }
      widgetId.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (widgetId.current !== null && window.turnstile) {
      window.turnstile.reset(widgetId.current);
      onToken("");
    }
  }, [resetSignal, onToken]);

  if (!sitekey) return null;

  return (
    <>
      <Script src={SCRIPT} strategy="afterInteractive" onReady={render} />
      <div ref={container} className="min-h-[65px]" />
    </>
  );
}
