import { type FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { homeFor } from "@/auth/roles";
import { AuthLayout } from "@/components/AuthLayout";
import { TextField } from "@/components/TextField";
import { Button } from "@/components/ui/button";
import { isEmail } from "@/lib/format";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const { session, me } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (session && me) return <Navigate to={homeFor(me.role)} replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setSubmitting(false);
    if (error) {
      setError(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message);
      return;
    }
    const from = (location.state as { from?: string } | null)?.from;
    navigate(from ?? "/app", { replace: true });
  }

  return (
    <AuthLayout
      title="Welcome back"
      intro="Log in to see what's waiting for you."
      words={["BACK", "TO", "WORK."]}
      done={[isEmail(email), password !== ""]}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <TextField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-12 rounded-xl text-base" disabled={submitting}>
          {submitting ? "Logging in…" : "Log in"}
        </Button>
      </form>
      <div className="flex justify-between gap-4 text-sm">
        <Link to="/register" className="underline underline-offset-4">
          Create an account
        </Link>
        <Link to="/forgot-password" className="underline underline-offset-4">
          Forgot password?
        </Link>
      </div>
    </AuthLayout>
  );
}
