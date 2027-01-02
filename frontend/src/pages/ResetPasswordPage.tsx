import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { AuthLayout } from "@/components/AuthLayout";
import { CenteredCard } from "@/components/CenteredCard";
import { TextField } from "@/components/TextField";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";

/** Opened from the email link. Supabase logs the user in from the link, then they choose a new password. */
export default function ResetPasswordPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <CenteredCard title="Loading…" />;

  if (!session) {
    return (
      <AuthLayout title="Link expired" words={["TOO", "LATE."]}>
        <p>This reset link is invalid or has expired.</p>
        <Link to="/forgot-password" className="text-sm underline underline-offset-4">
          Send a new link
        </Link>
      </AuthLayout>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("The passwords don't match.");
    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (error) setError(error.message);
    else navigate("/app", { replace: true });
  }

  return (
    <AuthLayout
      title="Choose a new password"
      words={["FRESH", "START."]}
      done={[password.length >= 8, confirm !== "" && confirm === password]}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <TextField
          id="password"
          label="New password"
          hint="8 or more characters."
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TextField
          id="confirm"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-12 rounded-xl text-base" disabled={submitting}>
          {submitting ? "Saving…" : "Save password"}
        </Button>
      </form>
    </AuthLayout>
  );
}
