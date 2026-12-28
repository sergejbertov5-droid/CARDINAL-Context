"use client";

// Global error handler for Better Auth auth errors.
// Errors are stored here so client-side pages can display them
// before any silent redirect occurs.

import { createContext, useContext, useState, useCallback } from "react";

type AuthErrorContextType = {
  error: string | null;
  setError: (error: string | null) => void;
  clearError: () => void;
};

const AuthErrorContext = createContext<AuthErrorContextType | undefined>(undefined);

export function AuthErrorProvider({ children }: { children: React.ReactNode }) {
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthErrorContext.Provider value={{ error, setError, clearError }}>
      {children}
    </AuthErrorContext.Provider>
  );
}

export function useAuthError() {
  const ctx = useContext(AuthErrorContext);
  if (ctx === undefined) {
    throw new Error("useAuthError must be used within an AuthErrorProvider");
  }
  return ctx;
}
