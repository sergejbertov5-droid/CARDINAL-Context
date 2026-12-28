"use client";

// /account — profile, password, sessions and account deletion. All actions
// go through the better-auth client (the same surface the app uses to sign in).

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Card, Button, Input, Label, Badge, Empty } from "@/components/ui";
import { useT } from "@/components/use-t";

export default function AccountPage() {
  const { t } = useT();
  const { data: session } = authClient.useSession();
  const user = session?.user;

  const [name, setName] = useState(user?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  const [cur, setCur] = useState("");
  const [newPw, setNewPw] = useState("");
  const [revoking, setRevoking] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const [signingOut, setSigningOut] = useState(false);

  const [deleting, setDeleting] = useState(false);
  const [delErr, setDelErr] = useState<string | null>(null);

  async function saveName() {
    setSaving(true);
    setSaveMsg(null);
    setSaveErr(null);
    try {
      await authClient.updateUser({ name: name.trim() || undefined });
      setSaveMsg(t("common.save") + " ✓");
    } catch (e) {
      setSaveErr(e instanceof Error ? e.message : "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword() {
    setRevoking(true);
    setPwMsg(null);
    setPwErr(null);
    try {
      await authClient.changePassword({
        currentPassword: cur,
        newPassword: newPw,
      });
      setCur("");
      setNewPw("");
      setPwMsg(t("account.passwordChanged"));
    } catch (e) {
      setPwErr(e instanceof Error ? e.message : "Password change failed.");
    } finally {
      setRevoking(false);
    }
  }

  async function signOutEverywhere() {
    if (!window.confirm(t("account.signOutEverywhereNote"))) return;
    setSigningOut(true);
    try {
      await authClient.revokeSessions();
      window.location.href = "/login";
    } catch {
      setSigningOut(false);
    }
  }

  async function deleteAccount() {
    const pw = window.prompt(t("auth.password") + " ?");
    if (pw === null) return; // cancelled
    if (!window.confirm(t("account.deleteAccountConfirm"))) return;
    setDeleting(true);
    setDelErr(null);
    try {
      await authClient.deleteUser({ password: pw });
      window.location.href = "/login";
    } catch (e) {
      setDelErr(e instanceof Error ? e.message : "Deletion failed.");
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-1 text-2xl font-semibold text-[var(--text)]">{t("account.title")}</h1>
      <p className="mb-5 text-sm text-[var(--text-dim)]">{user?.email}</p>

      <div className="flex flex-col gap-5">
        {/* Profile */}
        <Card>
          <h2 className="text-sm font-semibold text-[var(--text)]">{t("account.profile")}</h2>
          <div className="mt-3 flex flex-col gap-3">
            <div>
              <Label>{t("account.name")}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
            </div>
            <div>
              <Label>{t("account.email")}</Label>
              <Input value={user?.email ?? ""} disabled />
            </div>
            <Button onClick={saveName} disabled={saving} className="w-fit text-xs">
              {saving ? "…" : t("common.save")}
            </Button>
            {saveMsg && <span className="text-xs text-[var(--text-dim)]">{saveMsg}</span>}
            {saveErr && <span className="text-xs text-[var(--danger)]">{saveErr}</span>}
          </div>
        </Card>

        {/* Change password */}
        <Card>
          <h2 className="text-sm font-semibold text-[var(--text)]">{t("account.changePassword")}</h2>
          <div className="mt-3 flex flex-col gap-3">
            <div>
              <Label>{t("auth.currentPassword")}</Label>
              <Input
                type="password"
                value={cur}
                onChange={(e) => setCur(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div>
              <Label>{t("auth.newPassword")}</Label>
              <Input
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                minLength={8}
                autoComplete="new-password"
              />
            </div>
            <Button
              onClick={changePassword}
              disabled={revoking || cur.length === 0 || newPw.length < 8}
              className="w-fit text-xs"
            >
              {revoking ? "…" : t("account.changePassword")}
            </Button>
            {pwMsg && <span className="text-xs text-[var(--text-dim)]">{pwMsg}</span>}
            {pwErr && <span className="text-xs text-[var(--danger)]">{pwErr}</span>}
          </div>
        </Card>

        {/* Sessions */}
        <Card>
          <h2 className="text-sm font-semibold text-[var(--text)]">{t("account.signOutEverywhere")}</h2>
          <p className="mt-1 text-xs text-[var(--text-dim)]">{t("account.signOutEverywhereNote")}</p>
          <Button variant="outline" onClick={signOutEverywhere} disabled={signingOut} className="mt-3 text-xs">
            {signingOut ? "…" : t("account.signOutEverywhere")}
          </Button>
        </Card>

        {/* Danger zone */}
        <Card>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
            {t("account.danger")}
            <Badge tone="danger">{t("common.delete")}</Badge>
          </h2>
          <Button
            variant="danger"
            onClick={deleteAccount}
            disabled={deleting}
            className="mt-3 text-xs"
          >
            {deleting ? "…" : t("account.deleteAccount")}
          </Button>
          {delErr && <p className="mt-2 text-xs text-[var(--danger)]">{delErr}</p>}
        </Card>

        <Empty>{t("account.sessionsNote")}</Empty>
      </div>
    </div>
  );
}
