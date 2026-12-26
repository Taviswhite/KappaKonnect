import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Eye, EyeOff, Mail, Lock, User } from "lucide-react";
import logo from "@/assets/app-logo.png";
import { z } from "zod";
import { emailSchema, newPasswordSchema } from "@/lib/password-policy";

type Mode = "login" | "signup" | "forgot";

const loginSchema = z.object({
  email: z.string().trim().min(1, "Email, username, or phone number is required").max(254, "Too long"),
  password: z.string().min(1, "Password is required"),
});

const signupSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
  fullName: z.string().trim().min(2, "Name must be at least 2 characters").max(100, "Name is too long"),
});

const forgotSchema = z.object({ email: emailSchema });

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

const Auth = () => {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const { signIn, signUp, user, resendConfirmationEmail, sendPasswordReset } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromState = (location.state as { from?: { pathname: string; search?: string } } | null)?.from;
  const redirectPath = fromState ? `${fromState.pathname}${fromState.search || ""}` : "/";

  useEffect(() => {
    if (user) {
      navigate(redirectPath, { replace: true });
    }
  }, [user, navigate, redirectPath]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setNeedsConfirmation(false);
    setResetSent(false);
    if (next === "forgot" && !email.includes("@")) setEmail("");
  };

  const validate = (): boolean => {
    const schema = mode === "login" ? loginSchema : mode === "signup" ? signupSchema : forgotSchema;
    const parsed = schema.safeParse({ email, password, fullName });
    if (parsed.success) {
      setErrors({});
      return true;
    }
    const next: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === "string" && !next[key]) next[key] = issue.message;
    }
    setErrors(next);
    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    try {
      if (mode === "forgot") {
        const { error } = await sendPasswordReset(email);
        if (error) {
          toast.error("Could not send a reset link. Please try again in a few minutes.");
        } else {
          setResetSent(true);
        }
      } else if (mode === "login") {
        const { error } = await signIn(email, password);
        if (error) {
          if (/email not confirmed|email_not_confirmed/i.test(error.message)) {
            setNeedsConfirmation(true);
            toast.error("Please confirm your email before signing in. Check your inbox for the confirmation link.");
          } else if (/too many/i.test(error.message)) {
            toast.error(error.message);
          } else {
            toast.error("Invalid credentials. Please check your email, username, phone number, or password.");
          }
        } else {
          toast.success("Welcome back! You have successfully logged in.");
          navigate(redirectPath, { replace: true });
        }
      } else {
        const { error } = await signUp(email, password, fullName);
        if (error) {
          if (error.message.includes("already registered")) {
            toast.error("An account with this email already exists. Try logging in instead.");
          } else {
            toast.error(error.message);
          }
        } else {
          toast.success("Account created! Please check your email to confirm your account.");
          setNeedsConfirmation(true);
        }
      }
    } catch {
      toast.error("An unexpected error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const title = mode === "login" ? "Welcome Back" : mode === "signup" ? "Join the Brotherhood" : "Reset your password";
  const submitLabel = mode === "login" ? "Sign In" : mode === "signup" ? "Create Account" : "Send reset link";

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6 sm:mb-8">
          <img
            src={logo}
            alt="KappaKonnect Logo"
            className="w-20 h-20 sm:w-24 sm:h-24 mx-auto rounded-[22.4%] mb-4"
            loading="lazy"
            decoding="async"
          />
          <h1 className="page-title">KappaKonnect</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">Fraternity Management Portal</p>
        </div>

        <div className="glass-card rounded-2xl p-6 sm:p-8">
          <h2 className="text-2xl font-display font-bold text-foreground mb-6 text-center">{title}</h2>

          {mode === "forgot" && resetSent ? (
            <div className="space-y-4 text-center" role="status">
              <p className="text-sm text-muted-foreground">
                If an account exists for <span className="font-medium text-foreground">{email.trim()}</span>, we've sent
                a link to reset your password. The link expires after a short time.
              </p>
              <Button type="button" variant="outline" className="w-full" onClick={() => switchMode("login")}>
                Back to sign in
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {mode === "forgot" && (
                <p className="text-sm text-muted-foreground">
                  Enter the email address on your account and we'll send you a reset link.
                </p>
              )}

              {mode === "signup" && (
                <div className="space-y-2">
                  <Label htmlFor="fullName">Full Name</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                    <Input
                      id="fullName"
                      type="text"
                      autoComplete="name"
                      placeholder="John Doe"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="pl-10"
                      aria-invalid={!!errors.fullName}
                      aria-describedby={errors.fullName ? "fullName_error" : undefined}
                    />
                  </div>
                  <FieldError id="fullName_error" message={errors.fullName} />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">{mode === "login" ? "Email, Username, or Phone" : "Email"}</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="email"
                    type={mode === "login" ? "text" : "email"}
                    autoComplete={mode === "login" ? "username" : "email"}
                    placeholder={mode === "login" ? "email, username, or phone number" : "you@example.com"}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10"
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "email_error" : undefined}
                  />
                </div>
                <FieldError id="email_error" message={errors.email} />
              </div>

              {mode !== "forgot" && (
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10 pr-10"
                      aria-invalid={!!errors.password}
                      aria-describedby={errors.password ? "password_error" : undefined}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <FieldError id="password_error" message={errors.password} />
                  {mode === "login" && (
                    <div className="text-right">
                      <button
                        type="button"
                        className="text-xs text-brand hover:underline"
                        onClick={() => switchMode("forgot")}
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}
                </div>
              )}

              <Button type="submit" variant="hero" className="w-full" size="lg" disabled={isLoading}>
                {isLoading ? "Please wait..." : submitLabel}
              </Button>

              {mode === "forgot" && (
                <Button type="button" variant="ghost" className="w-full" onClick={() => switchMode("login")}>
                  Back to sign in
                </Button>
              )}
            </form>
          )}

          {needsConfirmation && (
            <div className="mt-4 p-4 rounded-lg bg-muted border border-border">
              <p className="text-sm text-foreground mb-2">
                <strong>Email confirmation required</strong>
              </p>
              <p className="text-xs text-muted-foreground mb-3">
                Please check your email and click the confirmation link. If you didn't receive it, you can resend it.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={async () => {
                  if (!email.includes("@")) {
                    toast.error("Enter the email address you signed up with.");
                    return;
                  }
                  setIsLoading(true);
                  const { error } = await resendConfirmationEmail(email);
                  setIsLoading(false);
                  if (error) {
                    toast.error(error.message);
                  } else {
                    toast.success("Confirmation email sent! Please check your inbox.");
                  }
                }}
                disabled={isLoading || !email}
              >
                Resend Confirmation Email
              </Button>
            </div>
          )}

          {mode !== "forgot" && (
            <div className="mt-6 text-center">
              <p className="text-muted-foreground">
                {mode === "login" ? "Don't have an account?" : "Already a member?"}
                <button
                  type="button"
                  onClick={() => switchMode(mode === "login" ? "signup" : "login")}
                  className="ml-1 text-brand hover:underline font-medium"
                >
                  {mode === "login" ? "Sign up" : "Sign in"}
                </button>
              </p>
            </div>
          )}
        </div>

        <p className="text-center text-sm text-muted-foreground mt-6">
          By continuing, you agree to the <Link to="/rules" className="underline underline-offset-4 hover:text-foreground">community rules</Link> and <Link to="/privacy" className="underline underline-offset-4 hover:text-foreground">privacy policy</Link>. <Link to="/support" className="underline underline-offset-4 hover:text-foreground">Get help</Link>
        </p>
      </div>
    </div>
  );
};

export default Auth;
