import { Link } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { AppShell } from "@/components/AppShell";

/** Placeholder home page for each role. The real dashboards come in later milestones. */
export default function DashboardPage({ title }: { title: string }) {
  const { me } = useAuth();

  return (
    <AppShell title={title}>
      <p>
        Welcome, {me?.full_name}. You're logged in as <strong>{me?.role}</strong>
        {me?.team ? ` in ${me.team.name}` : ""}.
      </p>
      <Link to="/tasks" className="w-fit text-link underline underline-offset-4">
        Go to tasks
      </Link>
    </AppShell>
  );
}
