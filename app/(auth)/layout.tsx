"use client";

// Centered auth layout: logo, a single card in the middle, language toggle.

import Link from "next/link";
import { Logo, FourStar } from "@/components/ui";
import { useT } from "@/components/use-t";
import { AuthErrorProvider } from "@/lib/auth-error-context";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { locale, setLocale } = useT();
  return (
    <AuthErrorProvider>
      <div className="flex min-h-screen flex-col">
        <header className="flex items-center justify-between px-5 py-4">
          <Link href="/">
            <Logo />
          </Link>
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
        </header>
        <main className="flex flex-1 items-start justify-center px-5 py-10">
          <div className="w-full max-w-sm">{children}</div>
        </main>
        <footer className="px-5 py-6 text-center text-xs text-[var(--text-dim)]">
          <span className="inline-flex items-center gap-1.5">
            <FourStar size={12} /> CARDINAL CONTEXT
          </span>
        </footer>
      </div>
    </AuthErrorProvider>
  );
}
