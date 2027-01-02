import { Building2, ClipboardList, History, LayoutDashboard, LogOut, Moon, ShieldCheck, Sun, UserRound, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { homeFor } from "@/auth/roles";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));

  function toggle() {
    document.documentElement.classList.toggle("dark", !dark);
    localStorage.setItem("theme", dark ? "light" : "dark");
    setDark(!dark);
  }

  return (
    <Button variant="outline" size="icon-lg" onClick={toggle} aria-label={dark ? "Use light mode" : "Use dark mode"}>
      {dark ? <Moon /> : <Sun />}
    </Button>
  );
}

/** Page frame for logged-in screens: sidebar on desktop, top bar and bottom tabs on phones. */
export function AppShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const { me, signOut } = useAuth();
  const navigate = useNavigate();
  if (!me) return null;

  const profile = { to: "/profile", label: "Profile", icon: UserRound };
  const adminPages = [
    { to: "/admin/people", label: "People", icon: Users },
    { to: "/admin/teams", label: "Teams", icon: Building2 },
    { to: "/admin/activity", label: "Activity", icon: History },
  ];
  const nav =
    me.role === "worker"
      ? [{ to: "/worker", label: "Tasks", icon: ClipboardList }, profile]
      : [
          { to: homeFor(me.role), label: me.role === "supervisor" ? "Review queue" : "Dashboard", icon: LayoutDashboard },
          { to: "/tasks", label: "Tasks", icon: ClipboardList },
          ...(me.role === "admin" ? adminPages : []),
          profile,
        ];

  async function handleLogout() {
    await signOut();
    navigate("/login", { replace: true });
  }

  const links = (className: string, activeClassName: string) =>
    nav.map(({ to, label, icon: Icon }) => (
      <NavLink key={to} to={to} end={to === "/admin"} className={({ isActive }) => cn(className, isActive && activeClassName)}>
        <Icon className="size-5" />
        {label}
      </NavLink>
    ));

  return (
    <div className="min-h-screen md:grid md:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-6 border-r bg-sidebar p-4 md:flex">
        <Link to="/app" className="flex items-center gap-2.5 px-2 text-lg font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="size-4" />
          </span>
          Task Trail
        </Link>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
          <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">{me.role}</p>
          {links(
            "flex h-10 items-center gap-3 rounded-lg px-3 text-sm text-sidebar-foreground hover:bg-accent",
            "bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent",
          )}
        </nav>
        <div className="flex items-center gap-2.5 rounded-xl bg-secondary p-3">
          <Avatar name={me.full_name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{me.full_name}</p>
            <p className="truncate text-xs text-muted-foreground">{me.team?.name ?? "All teams"}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Log out">
            <LogOut />
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col pb-20 md:pb-0">
        <header className="flex items-center justify-between gap-4 border-b px-4 py-4 md:px-8">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">{title}</h1>
            {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex gap-2">
            <ThemeToggle />
            <Button variant="outline" size="icon-lg" className="md:hidden" onClick={handleLogout} aria-label="Log out">
              <LogOut />
            </Button>
          </div>
        </header>
        <main className="flex w-full flex-col gap-5 p-4 md:px-8 md:py-6">{children}</main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t bg-sidebar py-2 md:hidden"
        aria-label="Main"
      >
        {links(
          "flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg py-1 text-[0.6875rem] text-muted-foreground sm:text-xs",
          "text-sidebar-accent-foreground",
        )}
      </nav>
    </div>
  );
}
