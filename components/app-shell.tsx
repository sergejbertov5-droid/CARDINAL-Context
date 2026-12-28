"use client";

// App shell: sticky sidebar (brand, nav, language toggle, sign out) around
// the authenticated pages, with a compact top bar on mobile.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Logo, FourStar } from "@/components/ui";
import { useT } from "@/components/use-t";

const NAV = [
  { href: "/dashboard", key: "nav.dashboard" },
  { href: "/projects", key: "nav.projects" },
  { href: "/pricing", key: "nav.pricing" },
  { href: "/account", key: "nav.settings" },
  { href: "/admin", key: "nav.admin" },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t, locale, setLocale } = useT();

  async function signOut() {
    await authClient.signOut();
    window.location.href = "/login";
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex min-h-screen flex-col sm:flex-row">
      {/* Mobile top bar */}
      <div className="sm:hidden">
        <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <Logo />
          <button onClick={signOut} className="text-xs text-[var(--text-dim)]">
            {t("nav.signOut")}
          </button>
        </div>
        <div className="flex gap-1 overflow-x-auto border-b border-[var(--border)] bg-[var(--surface)] px-2 py-2">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${
                isActive(n.href) ? "bg-white/5 text-[var(--text)]" : "text-[var(--text-dim)]"
              }`}
            >
              {t(n.key)}
            </Link>
          ))}
        </div>
      </div>

      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] p-4 sm:flex">
        <Logo />
        <nav className="mt-8 flex flex-col gap-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                isActive(n.href)
                  ? "bg-white/5 font-medium text-[var(--text)]"
                  : "text-[var(--text-dim)] hover:bg-white/5 hover:text-[var(--text)]"
              }`}
            >
              <FourStar size={14} className={isActive(n.href) ? "text-[var(--silver)]" : "text-[var(--border-strong)]"} />
              {t(n.key)}
            </Link>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-3 border-t border-[var(--border)] pt-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-dim)]">
            <span>LANGUAGE</span>
            <div className="flex gap-1">
              {(["ru", "en"] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => setLocale(l)}
                  className={`rounded px-1.5 py-0.5 text-[11px] uppercase ${
                    locale === l ? "bg-white/10 text-[var(--text)]" : "hover:text-[var(--text)]"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={signOut}
            className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text-dim)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)]"
          >
            {t("nav.signOut")}
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 sm:p-6">{children}</main>
    </div>
  );
}
