import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type AppRole = Database["public"]["Enums"]["app_role"];

type Profile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "user_id" | "full_name" | "email" | "phone" | "avatar_url" | "graduation_year" | "committee"
>;

interface UserRole {
  role: AppRole;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  roles: UserRole[];
  /** True until the session AND the signed-in user's profile/roles are known. */
  loading: boolean;
  /** True when the current session came from a password-recovery link. */
  isPasswordRecovery: boolean;
  /** Error reported by Supabase in the auth redirect URL (e.g. an expired link). */
  authRedirectError: string | null;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>;
  signIn: (identifier: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  hasRole: (role: AppRole) => boolean;
  resendConfirmationEmail: (email: string) => Promise<{ error: Error | null }>;
  sendPasswordReset: (email: string) => Promise<{ error: Error | null }>;
  completePasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Read before supabase-js consumes and clears the URL fragment during its
// asynchronous initialisation (this module is evaluated synchronously first).
function readAuthRedirect(): { recovery: boolean; error: string | null } {
  if (typeof window === "undefined") return { recovery: false, error: null };
  const params = new URLSearchParams(
    `${window.location.search.replace(/^\?/, "")}&${window.location.hash.replace(/^#/, "")}`,
  );
  const error = params.get("error_description") || params.get("error_code") || params.get("error");
  return { recovery: params.get("type") === "recovery", error: error ? error.replace(/\+/g, " ") : null };
}

const initialRedirect = readAuthRedirect();

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(initialRedirect.recovery);
  const [authRedirectError] = useState(initialRedirect.error);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") setIsPasswordRecovery(true);
      if (event === "SIGNED_OUT") setIsPasswordRecovery(false);
      setSession(nextSession);
      setSessionLoaded(true);
    });

    supabase.auth.getSession().then(({ data: { session: current } }) => {
      setSession(current);
      setSessionLoaded(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setRoles([]);
      setLoadedUserId(null);
      return;
    }

    let cancelled = false;
    (async () => {
      const [profileRes, rolesRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, user_id, full_name, email, phone, avatar_url, graduation_year, committee")
          .eq("user_id", userId)
          .maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userId),
      ]);
      if (cancelled) return;
      if (profileRes.error) console.error("Error fetching profile:", profileRes.error.message);
      if (rolesRes.error) console.error("Error fetching roles:", rolesRes.error.message);
      setProfile(profileRes.data ?? null);
      setRoles(rolesRes.data ?? []);
      setLoadedUserId(userId);
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const loading = !sessionLoaded || (userId !== null && loadedUserId !== userId);

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: { full_name: fullName.trim() },
      },
    });
    return { error: error as Error | null };
  };

  const signIn = async (identifier: string, password: string) => {
    const trimmed = identifier.trim();

    if (trimmed.includes("@")) {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmed.toLowerCase(),
        password,
      });
      return { error: error as Error | null };
    }

    // Username/phone logins resolve the email server-side; RLS keeps other
    // members' emails out of reach of unauthenticated clients.
    const { data, error } = await supabase.functions.invoke<{
      access_token?: string;
      refresh_token?: string;
      error?: string;
    }>("login-with-identifier", { body: { identifier: trimmed, password } });

    if (error || !data?.access_token || !data.refresh_token) {
      return {
        error: new Error(
          data?.error || "Invalid login credentials. Please check your email, username, or phone number.",
        ),
      };
    }

    const { error: setSessionError } = await supabase.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    return { error: setSessionError as Error | null };
  };

  const resendConfirmationEmail = async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    return { error: error as Error | null };
  };

  const sendPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setRoles([]);
    setIsPasswordRecovery(false);
  };

  const completePasswordRecovery = useCallback(() => setIsPasswordRecovery(false), []);

  const hasRole = useCallback((role: AppRole) => roles.some((r) => r.role === role), [roles]);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        profile,
        roles,
        loading,
        isPasswordRecovery,
        authRedirectError,
        signUp,
        signIn,
        signOut,
        hasRole,
        resendConfirmationEmail,
        sendPasswordReset,
        completePasswordRecovery,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
