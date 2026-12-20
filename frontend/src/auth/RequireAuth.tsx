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

  if (error || !me) {
    const noProfile = isAxiosError(error) && error.response?.status === 401;
    return (
      <CenteredCard title={noProfile ? "Account not set up" : "Can't reach the server"}>
        <p className="text-sm text-muted-foreground">
          {noProfile
            ? "You logged in, but no Task Trail profile is linked to this account. Ask an admin to set it up."
            : "The Task Trail API isn't responding. Check that the backend is running, then try again."}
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

/** "/" sends each user to their role's home page. */
export function RoleRedirect() {
  const { me } = useAuth();
  return <Navigate to={homeFor(me?.role)} replace />;
}
