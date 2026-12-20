import { useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/ui/button";

/** Placeholder home page for each role. The real dashboards come in later milestones. */
export default function DashboardPage({ title }: { title: string }) {
  const { me, signOut } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <main className="min-h-screen p-6 flex flex-col gap-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{title}</h1>
        <Button variant="outline" onClick={handleLogout}>
          Log out
        </Button>
      </header>
      <p>
        Welcome, {me?.full_name}. You're logged in as <strong>{me?.role}</strong>
        {me?.team ? ` in ${me.team.name}` : ""}.
      </p>
    </main>
  );
}
