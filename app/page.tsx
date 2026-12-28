"use client";

// Public landing page: hero, four feature cards, CTA to register/login,
// language toggle. No data access — purely presentational.

import Link from "next/link";
import { Logo, FourStar, Button } from "@/components/ui";
import { useT } from "@/components/use-t";

const FEATURES = [
  { icon: 0, title: "landing.feat1T", body: "landing.feat1" },
  { icon: 1, title: "landing.feat2T", body: "landing.feat2" },
  { icon: 2, title: "landing.feat3T", body: "landing.feat3" },
  { icon: 3, title: "landing.feat4T", body: "landing.feat4" },
] as const;

export default function Landing() {
  const { t, locale, setLocale } = useT();

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--border)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Logo />
          <div className="flex items-center gap-4">
            <div className="flex gap-1">
              {(["ru", "en"] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => setLocale(l)}
                  className={`rounded px-1.5 py-0.5 text-[11px] uppercase ${
                    locale === l ? "bg-white/10 text-[var(--text)]" : "text-[var(--text-dim)] hover:text-[var(--text)]"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <Button as="a" variant="ghost" href="/login">
              {t("nav.signIn")}
            </Button>
            <Button as="a" href="/register">
              {t("nav.register")}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5">
        <section className="flex flex-col items-start py-16 sm:py-24">
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--text-dim)]">
            <FourStar size={13} className="text-[var(--silver)]" />
            SaaS v1.0.0
          </span>
          <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-[var(--text)] sm:text-5xl">
            {t("landing.heroTitle")}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--text-dim)] sm:text-lg">
            {t("landing.heroSub")}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button as="a" href="/register" className="px-6 py-3 text-base">
              {t("landing.cta")}
            </Button>
            <Button as="a" href="/pricing" variant="outline" className="px-6 py-3 text-base">
              {t("landing.cta2")}
            </Button>
          </div>
        </section>

        <section className="grid gap-4 pb-20 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="cc-card p-6">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--silver)]">
                <FourStar size={16} />
              </div>
              <h3 className="text-sm font-semibold text-[var(--text)]">{t(f.title)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-dim)]">{t(f.body)}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-[var(--border)]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-5 py-6 text-xs text-[var(--text-dim)] sm:flex-row sm:items-center">
          <span>© {new Date().getFullYear()} CARDINAL CONTEXT</span>
          <Link href="/pricing" className="hover:text-[var(--text)]">
            {t("nav.pricing")}
          </Link>
        </div>
      </footer>
    </div>
  );
}
