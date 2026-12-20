import type { Session } from "@supabase/supabase-js";
import { createContext, useContext } from "react";

import type { Me } from "@/lib/api";

export type AuthState = {
  session: Session | null;
  me: Me | undefined;
  loading: boolean;
  error: unknown;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
