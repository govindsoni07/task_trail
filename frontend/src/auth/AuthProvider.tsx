import type { Session } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import { getMe } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { AuthContext } from "./AuthContext";

/** Tracks the Supabase session and loads the user's profile and role from GET /api/me/. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const meQuery = useQuery({
    queryKey: ["me", userId],
    queryFn: getMe,
    enabled: Boolean(userId),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    queryClient.clear(); // so the next person to log in here never sees the last person's tasks
  }, [queryClient]);

  const value = useMemo(
    () => ({
      session,
      me: meQuery.data,
      loading: !ready || (Boolean(userId) && meQuery.isPending),
      error: meQuery.error,
      signOut,
    }),
    [session, meQuery.data, meQuery.isPending, meQuery.error, ready, userId, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
