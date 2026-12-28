"use client";

// Guarded layout for all authenticated pages: without a session the user
// is sent to /login, otherwise the AppShell sidebar wraps the content.

import { authClient } from "@/lib/auth-client";
import { AppShell } from "@/components/app-shell";
import { Spinner } from "@/components/ui";
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (!session?.user) {
    // No session: kick the user to login, preserving intended destination.
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
