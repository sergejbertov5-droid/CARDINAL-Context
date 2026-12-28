"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Card, Button, Input, Label } from "@/components/ui";
import { useT } from "@/components/use-t";

export default function RegisterPage() {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Read auth error from sessionStorage (set by Better Auth onError handlers)
  useEffect(() => {
    const stored = window.sessionStorage.getItem("cc-auth-error");
    if (stored) {
      setErr(stored);
      window.sessionStorage.removeItem("cc-auth-error");
    }
  }, []);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function doRegister() {
    setBusy(true);
    setErr(null);
    try {
      await authClient.signUp.email({ name, email, password });
      const url = new URL(window.location.href);
      url.searchParams.set("dashboard", "true");
      window.location.href = url.toString();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h1 className="text-lg font-semibold text-[var(--text)]">{t("auth.signUp")}</h1>
      <p className="mt-1 text-sm text-[var(--text-dim)]">{t("auth.sessionsNote")}</p>

      <form
        className="mt-5 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          doRegister();
        }}
      >
        <div>
          <Label>{t("auth.name")}</Label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" />
        </div>
        <div>
          <Label>{t("auth.email")}</Label>
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </div>
        <div>
          <Label>{t("auth.password")}</Label>
          <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
        </div>
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "…" : t("auth.signUp")}
        </Button>
      </form>

      {err && <p className="mt-3 text-sm text-[var(--danger)]">{err}</p>}

      <p className="mt-5 text-sm">
        <Link href="/login" className="text-[var(--silver)] hover:text-[var(--text)]">
          {t("auth.haveAccount")}
        </Link>
      </p>
    </Card>
  );
}
