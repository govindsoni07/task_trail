import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";

import { AuthLayout } from "@/components/AuthLayout";
import { TextField } from "@/components/TextField";
import { Button } from "@/components/ui/button";
import { isEmail } from "@/lib/format";
import { supabase } from "@/lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setSubmitting(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <AuthLayout
      title="Reset your password"
      intro={sent ? undefined : "We'll email you a link to choose a new one."}
      words={["IT", "HAPPENS."]}
      done={[isEmail(email), sent]}
    >
      {sent ? (
        <p>If an account exists for {email}, we've emailed a link to reset the password.</p>
      ) : (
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
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="h-12 rounded-xl text-base" disabled={submitting}>
            {submitting ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}
      <Link to="/login" className="text-sm underline underline-offset-4">
        Back to login
      </Link>
    </AuthLayout>
  );
}
