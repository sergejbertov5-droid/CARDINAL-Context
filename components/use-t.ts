"use client";

// Client i18n hook. Reads the "cc-locale" cookie (falls back to "ru"),
// and exposes t(path) plus a setLocale() that persists the choice.

import { useCallback, useEffect, useState } from "react";
import { t as translate, normalizeLocale, type Locale } from "@/lib/i18n";

const COOKIE = "cc-locale";
// Fired by setLocale() so every useT instance re-reads the cookie; without it a
// toggle in one instance (e.g. the AppShell sidebar) would not re-render the
// others (each holds its own React state), leaving page content out of sync.
const LOCALE_EVENT = "cc-locale-change";

function readLocale(): Locale {
  if (typeof document === "undefined") return "ru";
  const m = document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE}=`));
  return normalizeLocale(m ? m.split("=")[1] : undefined);
}

export function useT() {
  const [locale, setLocaleState] = useState<Locale>("ru");

  useEffect(() => {
    setLocaleState(readLocale());
    const onSync = () => setLocaleState(readLocale());
    window.addEventListener(LOCALE_EVENT, onSync);
    return () => window.removeEventListener(LOCALE_EVENT, onSync);
  }, []);

  const setLocale = useCallback((l: Locale) => {
    document.cookie = `${COOKIE}=${l}; path=/; max-age=${60 * 60 * 24 * 30}; same-site=lax`;
    setLocaleState(l);
    window.dispatchEvent(new Event(LOCALE_EVENT));
  }, []);

  const tr = useCallback((path: string) => translate(locale, path), [locale]);

  return { locale, setLocale, t: tr };
}
