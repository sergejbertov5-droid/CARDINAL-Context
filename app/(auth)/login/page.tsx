"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Card, Button, Input, Label } from "@/components/ui";
import { useT } from "@/components/use-t";

type Tab = "password" | "code";

export default function LoginPage() {
  const { t } = useT();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("password");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Read auth error from sessionStorage (set by Better Auth onError handlers)
  useEffect(() => {
    const stored = window.sessionStorage.getItem("cc-auth-error");
    if (stored) {
      setErr(stored);
      window.sessionStorage.removeItem("cc-auth-error");
    }
  }, []);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");

  async function doPassword() {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      await authClient.signIn.email({ email, password });
      router.push("/dashboard");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Sign in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function sendCode() {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "sign-in",
      });
      setMsg(t("auth.recoverSent"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to send code.");
    } finally {
      setBusy(false);
    }
  }

  async function doCode() {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      await authClient.signIn.emailOtp({ email, otp });
      router.push("/dashboard");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h1 className="text-lg font-semibold text-[var(--text)]">{t("auth.signIn")}</h1>
      <p className="mt-1 text-sm text-[var(--text-dim)]">{t("auth.sessionsNote")}</p>

      <div className="mt-5 flex rounded-lg border border-[var(--border)] p-0.5">
        <button
          onClick={() => setTab("password")}
          className={`flex-1 rounded-md py-1.5 text-xs ${tab === "password" ? "bg-white/10 font-medium text-[var(--text)]" : "text-[var(--text-dim)]"}`}
        >
          {t("auth.otpTab")}
        </button>
        <button
          onClick={() => setTab("code")}
          className={`flex-1 rounded-md py-1.5 text-xs ${tab === "code" ? "bg-white/10 font-medium text-[var(--text)]" : "text-[var(--text-dim)]"}`}
        >
          {t("auth.otpTabCode")}
        </button>
      </div>

      <form
        className="mt-5 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (tab === "password") doPassword();
          else doCode();
        }}
      >
        {tab === "code" && (
          <>
            <div>
              <Label>{t("auth.email")}</Label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div>
              <Label>{t("auth.otp")}</Label>
              <Input inputMode="numeric" required value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="123456" />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "…" : t("auth.verify")}
            </Button>
            <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={sendCode}>
              {t("auth.sendOtp")}
            </Button>
          </>
        )}

        {tab === "password" && (
          <>
            <div>
              <Label>{t("auth.email")}</Label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div>
              <Label>{t("auth.password")}</Label>
              <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "…" : t("auth.signIn")}
            </Button>
          </>
        )}
      </form>

      {err && <p className="mt-3 text-sm text-[var(--danger)]">{err}</p>}
      {msg && <p className="mt-3 text-sm text-[var(--warn)]">{msg}</p>}
      {tab === "code" && <p className="mt-3 text-xs text-[var(--text-dim)]">{t("auth.devNote")}</p>}

      <div className="mt-5 flex flex-col gap-1.5 text-sm">
        <Link href="/recover" className="text-[var(--text-dim)] hover:text-[var(--text)]">
          {t("auth.forgot")}
        </Link>
        <Link href="/register" className="text-[var(--silver)] hover:text-[var(--text)]">
          {t("auth.noAccount")}
        </Link>
      </div>
    </Card>
  );
}
