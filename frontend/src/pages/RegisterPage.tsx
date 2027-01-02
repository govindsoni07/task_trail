import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { homeFor } from "@/auth/roles";
import { AuthLayout } from "@/components/AuthLayout";
import { CenteredCard } from "@/components/CenteredCard";
import { TextField } from "@/components/TextField";
import { Button } from "@/components/ui/button";
import { isEmail } from "@/lib/format";
import { getInvite, register } from "@/lib/register";
import { supabase } from "@/lib/supabase";
import { apiErrors } from "@/lib/tasks";

/**
 * Creates a login in Supabase, then a profile in our API. If Supabase wants the email confirmed first,
 * the person comes back here after confirming, and only the second half is left to do.
 */
export default function RegisterPage() {
  const { session, me, loading } = useAuth();
  const [startedAs, setStartedAs] = useState<string | null>(null);
  const formKey = startedAs ?? session?.user.id ?? "new";

  // Signing up logs them in halfway through. Keep the form on screen until their profile exists too.
  if (loading && startedAs === null) return <CenteredCard title="Loading…" />;
  if (session && me) return <Navigate to={homeFor(me.role)} replace />;
  // A new key when they log in, so the form starts with the answers saved in their login.
  return <RegisterForm key={formKey} onStart={() => setStartedAs(formKey)} />;
}

function RegisterForm({ onStart }: { onStart: () => void }) {
  const { session, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const saved = (session?.user.user_metadata ?? {}) as { full_name?: string; workspace?: string; invite?: string };

  const [fullName, setFullName] = useState(saved.full_name ?? "");
  const [workspace, setWorkspace] = useState(saved.workspace ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [checkEmail, setCheckEmail] = useState(false);
  const code = params.get("invite") ?? saved.invite ?? "";
  const invite = useQuery({
    queryKey: ["invite", code],
    queryFn: () => getInvite(code),
    enabled: code !== "",
    retry: false,
  });

  const submit = useMutation({
    mutationFn: async () => {
      const profile = { full_name: fullName.trim(), workspace: workspace.trim(), invite: code };
      if (!session) {
        if (password.length < 8) throw new Error("Use at least 8 characters for the password.");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: profile, emailRedirectTo: `${window.location.origin}/register` },
        });
        if (error) throw error;
        // Supabase answers like this, without an error, when the email already has an account.
        if (data.user?.identities?.length === 0) throw new Error("This email already has an account. Log in instead.");
        if (!data.session) return setCheckEmail(true);
      }
      await register(profile);
      // RegisterPage sends them to their home page as soon as their profile loads.
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    },
  });
  const errors = submit.isError ? messages(submit.error) : {};

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onStart();
    submit.mutate();
  }

  if (checkEmail) {
    return (
      <AuthLayout title="Check your email" words={["ALMOST", "THERE."]} done={[true, true, true, false]}>
        <p className="text-muted-foreground">
          We sent a link to <strong className="text-foreground">{email}</strong>. Open it to finish creating your account.
        </p>
        <Link to="/login" className="text-sm underline underline-offset-4">
          Back to log in
        </Link>
      </AuthLayout>
    );
  }

  if (code && invite.isPending) return <CenteredCard title="Opening your invite…" />;
  if (code && invite.isError) {
    return (
      <AuthLayout title="This invite didn't work" words={["ASK", "AGAIN."]}>
        <p className="text-sm text-muted-foreground">{apiErrors(invite.error).form}</p>
        {session ? (
          <Button variant="outline" onClick={signOut}>
            Log out
          </Button>
        ) : (
          <Link to="/login" className="text-sm underline underline-offset-4">
            Log in
          </Link>
        )}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={invite.data ? `Join ${invite.data.team}` : session ? "Finish setting up" : "Create your account"}
      intro={
        invite.data
          ? `You're joining as a ${invite.data.role}.${invite.data.supervisor ? ` ${invite.data.supervisor} will review your work.` : ""}`
          : "You'll be the manager of a new workspace. Invite your team once you're in."
      }
      words={invite.data ? ["YOU'RE", "ON THE", "TEAM."] : ["START", "WITH", "PROOF."]}
      done={[
        fullName.trim() !== "",
        ...(code ? [] : [workspace.trim() !== ""]),
        ...(session ? [] : [isEmail(email), password.length >= 8]),
      ]}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <TextField
          id="full_name"
          label="Your name"
          autoComplete="name"
          required
          maxLength={200}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
        {!code && (
          <TextField
            id="workspace"
            label="Workspace name"
            placeholder="Your business, building or team"
            required
            maxLength={200}
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value)}
          />
        )}
        {!session && (
          <>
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
              hint="8 or more characters."
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </>
        )}
        {Object.values(errors).map((message) => (
          <p key={message} role="alert" className="text-sm text-destructive">
            {message}
          </p>
        ))}
        <Button type="submit" className="h-12 rounded-xl text-base" disabled={submit.isPending}>
          {submit.isPending ? "Setting up…" : session ? "Finish" : "Create account"}
        </Button>
      </form>
      {session ? (
        <button type="button" onClick={signOut} className="w-fit text-sm underline underline-offset-4">
          Log out
        </button>
      ) : (
        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link to="/login" className="text-foreground underline underline-offset-4">
            Log in
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}

/** Our API's errors come as JSON. Supabase's and our own are plain Errors. */
function messages(error: Error): Record<string, string> {
  return "isAxiosError" in error ? apiErrors(error) : { form: error.message };
}
