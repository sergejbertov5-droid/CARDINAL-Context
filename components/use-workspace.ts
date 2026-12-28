"use client";

// Resolves the user's personal workspace (GET /api/workspace creates it on
// first use) and exposes workspaceId + subscription tier to the UI.

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";

export interface WorkspaceInfo {
  id: string;
  name: string;
  tier: string;
  planPriceRub: number;
}

export function usePersonalWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const w = await api.get<WorkspaceInfo & { tier?: string }>("/api/workspace");
      setWorkspace({
        id: w.id,
        name: w.name,
        tier: w.tier ?? "FREE",
        planPriceRub: w.planPriceRub ?? 0,
      });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load workspace.");
      setWorkspace(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { workspace, error, loading, reload: load };
}
