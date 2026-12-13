import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Lock, Mail } from "lucide-react";
import logo from "@/assets/logo.jpeg";
import { emailSchema, PASSWORD_MIN_LENGTH, validateNewPassword } from "@/lib/password-policy";

function RequestNewLink({ reason }: { reason: string }) {
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email address");
      return;
    }
    setError(null);
    setSending(true);
    const { error: sendError } = await sendPasswordReset(parsed.data);
    setSending(false);
    if (sendError) {
      toast.error("Could not send a reset link. Please try again in a few minutes.");
      return;
    }
    setSent(true);
  };

  if (sent) {
    return (
      <p className="text-sm text-muted-foreground text-center" role="status">
        If that email belongs to an account, a new reset link is on its way. Links expire after a short time, so use it
        soon.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p className="text-sm text-muted-foreground" role="alert">
        {reason}
      </p>
      <div className="space-y-2">
        <Label htmlFor="reset_email">Email</Label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <Input
            id="reset_email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="pl-10"
            aria-invalid={!!error}
            aria-describedby={error ? "reset_email_error" : undefined}
          />
        </div>
        {error && (
          <p id="reset_email_error" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <Button type="submit" variant="hero" className="w-full" disabled={sending}>
        {sending ? "Sending..." : "Send a new reset link"}
      </Button>
      <p className="text-center text-sm">
        <Link to="/auth" className="text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

const ResetPassword = () => {
  const { session, loading, isPasswordRecovery, authRedirectError, completePasswordRecovery } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validateNewPassword(password, confirmPassword);
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError(null);
    setIsSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setIsSaving(false);
      setFormError(
        /expired|invalid|session/i.test(error.message)
          ? "This reset link has expired. Request a new one below."
          : error.message,
      );
      return;
    }
    // Revoke every other session (including any an attacker may hold) now that
    // the password has changed, then ask for a fresh sign-in.
    await supabase.auth.signOut({ scope: "global" });
    completePasswordRecovery();
    setIsSaving(false);
    toast.success("Password updated. Sign in with your new password.");
    navigate("/auth", { replace: true });
  };

  let body: React.ReactNode;
  if (loading) {
    body = (
      <p className="text-sm text-muted-foreground text-center" role="status">
        Checking your reset link...
      </p>
    );
  } else if (authRedirectError && !session) {
    body = <RequestNewLink reason="This password reset link is invalid or has expired." />;
  } else if (!session || !isPasswordRecovery) {
    body = session ? (
      <div className="space-y-4 text-center">
        <p className="text-sm text-muted-foreground">
          You're already signed in. To change your password, use Settings, which asks for your current password.
        </p>
        <Button asChild variant="hero">
          <Link to="/settings">Go to Settings</Link>
        </Button>
      </div>
    ) : (
      <RequestNewLink reason="Open this page from the password reset link in your email, or request a new link." />
    );
  } else {
    body = (
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="new_password">New Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="new_password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10"
              aria-describedby="new_password_hint"
            />
          </div>
          <p id="new_password_hint" className="text-xs text-muted-foreground">
            At least {PASSWORD_MIN_LENGTH} characters.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm_new_password">Confirm New Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="confirm_new_password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pl-10"
              aria-invalid={!!formError}
              aria-describedby={formError ? "reset_form_error" : undefined}
            />
          </div>
        </div>
        {formError && (
          <p id="reset_form_error" className="text-sm text-destructive" role="alert">
            {formError}
          </p>
        )}
        <Button type="submit" variant="hero" className="w-full" size="lg" disabled={isSaving}>
          {isSaving ? "Updating..." : "Update Password"}
        </Button>
      </form>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6 sm:mb-8">
          <img
            src={logo}
            alt="KappaKonnect Logo"
            className="w-20 h-20 sm:w-24 sm:h-24 mx-auto rounded-xl object-cover shadow-lg mb-4"
          />
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground">Reset Password</h1>
        </div>
        <div className="glass-card rounded-2xl p-8">{body}</div>
      </div>
    </div>
  );
};

export default ResetPassword;
