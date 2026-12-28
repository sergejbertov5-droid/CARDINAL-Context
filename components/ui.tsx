"use client";

import * as React from "react";
import Link from "next/link";

// Shared, dependency-free UI primitives in the CARDINAL design language
// (graphite surfaces, silver accents, white type).

export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`cc-card p-4 sm:p-5 ${className}`}>{children}</div>;
}

export function Button({
  as: As = "button",
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  as?: "button" | "a";
  variant?: "primary" | "ghost" | "danger" | "outline";
  href?: string;
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed";
  const styles: Record<string, string> = {
    primary: "cc-btn-primary",
    ghost: "text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/5",
    outline: "border border-[var(--border-strong)] text-[var(--text)] hover:bg-white/5",
    danger: "border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger)]/10",
  };
  const cls = `${base} ${styles[variant]} ${className}`;
  if (As === "a") {
    return (
      <Link href={props.href ?? "#"} className={cls}>
        {props.children}
      </Link>
    );
  }
  return (
    <button className={cls} {...(props as React.ButtonHTMLAttributes<HTMLButtonElement>)}>
      {props.children}
    </button>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { className = "", ...rest } = props;
  return (
    <input
      className={`w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-dim)] focus:border-[var(--border-strong)] ${className}`}
      {...rest}
    />
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className = "", ...rest } = props;
  return (
    <textarea
      className={`w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-dim)] focus:border-[var(--border-strong)] ${className}`}
      {...rest}
    />
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-[var(--text-dim)]">{children}</label>;
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "ok" | "warn" | "danger" | "accent" }) {
  const tones: Record<string, string> = {
    neutral: "border-[var(--border)] text-[var(--text-dim)]",
    ok: "border-[var(--ok)]/40 text-[var(--ok)]",
    warn: "border-[var(--warn)]/40 text-[var(--warn)]",
    danger: "border-[var(--danger)]/40 text-[var(--danger)]",
    accent: "border-[var(--silver)]/40 text-[var(--silver)]",
  };
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function FourStar({ size = 18, className = "" }: { size?: number; className?: string }) {
  // Four-pointed "cardinal" star mark.
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden
    >
      <path
        d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function Logo({ size = 18 }: { size?: number }) {
  return (
    <Link href="/" className="flex items-center gap-2 text-[var(--text)]">
      <span className="text-[var(--silver)]">
        <FourStar size={size} />
      </span>
      <span className="text-sm font-semibold tracking-[0.18em] text-[var(--text)]">
        CARDINAL
      </span>
      <span className="text-sm font-light tracking-[0.18em] text-[var(--text-dim)]">
        CONTEXT
      </span>
    </Link>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-10 text-[var(--text-dim)]">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--silver)]" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--text-dim)]">
      {children}
    </div>
  );
}
