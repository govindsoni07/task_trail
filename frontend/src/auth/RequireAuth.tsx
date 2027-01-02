import { isAxiosError } from "axios";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { CenteredCard } from "@/components/CenteredCard";
import { Button } from "@/components/ui/button";
import { useAuth } from "./AuthContext";
import { homeFor, type Role } from "./roles";

/** Shows children only to logged-in users, and only to the given roles if `roles` is set. */
export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { session, me, loading, error, signOut } = useAuth();
  const location = useLocation();

  if (loading) return <CenteredCard title="Loading…" />;

  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  // They have a login but never finished registering.
  const denied = isAxiosError(error) && error.response?.status === 401 ? error.response : undefined;
  if (denied?.data?.detail === "No active profile for this user") return <Navigate to="/register" replace />;

  const turnedOff = denied?.data?.detail === "This account has been turned off.";
  if (error || !me) {
    return (
      <CenteredCard title={turnedOff ? "Account turned off" : denied ? "Your login has expired" : "Can't reach the server"}>
        <p className="text-sm text-muted-foreground">
          {turnedOff
            ? "You can't use Task Trail with this account right now. Ask your manager or admin."
            : denied
            ? "Log out, then log in again."
            : "The Task Trail API isn't responding. Check that the backend is running, then reload this page."}
        </p>
        <Button variant="outline" onClick={signOut}>
          Log out
        </Button>
      </CenteredCard>
    );
  }

  if (roles && !roles.includes(me.role)) return <Navigate to={homeFor(me.role)} replace />;

  return children;
}

/** "/app" sends each user to their role's home page. */
export function RoleRedirect() {
  const { me } = useAuth();
  return <Navigate to={homeFor(me?.role)} replace />;
}
