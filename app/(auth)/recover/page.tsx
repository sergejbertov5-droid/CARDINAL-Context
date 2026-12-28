"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Card, Button, Input, Label } from "@/components/ui";
import { useT } from "@/components/use-t";

type Tab = "link" | "code";

export default function RecoverPage() {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>("code");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");

  async function sendLink() {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const { error } = await authClient.requestPasswordReset({ email });
      if (error) throw new Error(error.code === "EMAIL_NOT_CONFIGURED" ? "EMAIL_NOT_CONFIGURED" : error.message ?? "Failed.");
      setMsg(t("auth.recoverSent"));
    } catch (e) {
      // Show localized error if mail is not configured
      const err = e instanceof Error ? e.message : "Failed.";
      if (err.includes("EMAIL_NOT_CONFIGURED")) {
        setErr(t("auth.mailNotConfigured"));
      } else {
        setErr(err);
      }
    } finally {
      setBusy(false);
    }
  }

  async function sendOtp() {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const { error } = await authClient.emailOtp.requestPasswordReset({ email });
      if (error) throw new Error(error.code === "EMAIL_NOT_CONFIGURED" ? "EMAIL_NOT_CONFIGURED" : error.message ?? "Failed to send code.");
      setMsg(t("auth.recoverSent"));
    } catch (e) {
      // Show localized error if mail is not configured
      const err = e instanceof Error ? e.message : "Failed to send code.";
      if (err.includes("EMAIL_NOT_CONFIGURED")) {
        setErr(t("auth.mailNotConfigured"));
      } else {
        setErr(err);
      }
    } finally {
      setBusy(false);
    }
  }

  async function doReset() {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const { error } = await authClient.emailOtp.resetPassword({ email, otp, password: newPassword });
      if (error) throw new Error(error.message ?? "Reset failed.");
      window.location.href = "/login";
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Reset failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h1 className="text-lg font-semibold text-[var(--text)]">{t("auth.recover")}</h1>
      <p className="mt-1 text-sm text-[var(--text-dim)]">{t("auth.sessionsNote")}</p>

      <div className="mt-5 flex rounded-lg border border-[var(--border)] p-0.5">
        <button
          onClick={() => setTab("code")}
          className={`flex-1 rounded-md py-1.5 text-xs ${tab === "code" ? "bg-white/10 font-medium text-[var(--text)]" : "text-[var(--text-dim)]"}`}
        >
          {t("auth.otpTabCode")}
        </button>
        <button
          onClick={() => setTab("link")}
          className={`flex-1 rounded-md py-1.5 text-xs ${tab === "link" ? "bg-white/10 font-medium text-[var(--text)]" : "text-[var(--text-dim)]"}`}
        >
          {t("auth.otpTab")}
        </button>
      </div>

      <div className="mt-5 flex flex-col gap-3">
        <div>
          <Label>{t("auth.email")}</Label>
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </div>

        {tab === "code" && (
          <>
            <div>
              <Label>{t("auth.otp")}</Label>
              <Input inputMode="numeric" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="123456" />
            </div>
            <div>
              <Label>{t("auth.newPassword")}</Label>
              <Input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" />
            </div>
            <Button variant="outline" disabled={busy} onClick={sendOtp} className="w-full">
              {t("auth.sendOtp")}
            </Button>
            <Button disabled={busy || !otp || !newPassword} onClick={doReset} className="w-full">
              {busy ? "…" : t("auth.verify")}
            </Button>
            <p className="text-xs text-[var(--text-dim)]">{t("auth.devNote")}</p>
          </>
        )}

        {tab === "link" && (
          <Button variant="outline" disabled={busy} onClick={sendLink} className="w-full">
            {t("auth.sendOtp")}
          </Button>
        )}
      </div>

      {err && <p className="mt-3 text-sm text-[var(--danger)]">{err}</p>}
      {msg && <p className="mt-3 text-sm text-[var(--warn)]">{msg}</p>}

      <p className="mt-5 text-sm">
        <Link href="/login" className="text-[var(--text-dim)] hover:text-[var(--text)]">
          {t("common.back")} · {t("auth.signIn")}
        </Link>
      </p>
    </Card>
  );
}
