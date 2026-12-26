import { useQueryClient } from "@tanstack/react-query";
import { pickChapter, setActiveChapterId } from "@/lib/active-chapter";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { siteUrl } from "@/lib/site";
import type { Database } from "@/integrations/supabase/types";

export type AppRole = Database["public"]["Enums"]["app_role"];

type Profile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "user_id" | "full_name" | "email" | "phone" | "avatar_url" | "graduation_year" | "committee"
>;

interface UserRole {
  role: AppRole;
}

export interface UserChapter {
  id: string;
  name: string;
  /** Default for new events. */
  timezone: string;
  role: AppRole;
  isPrimary: boolean;
}

const fetchProfile = (userId: string) =>
  supabase.from("profiles").select("id, user_id, full_name, email, phone, avatar_url, graduation_year, committee").eq("user_id", userId).maybeSingle();

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  /** The user's role in the active chapter. */
  roles: UserRole[];
  /** Active memberships in active chapters. */
  chapters: UserChapter[];
  activeChapter: UserChapter | null;
  switchChapter: (id: string) => void;
  /** Re-reads memberships, e.g. after joining a chapter. */
  refreshChapters: () => Promise<void>;
  /** Re-reads the name and photo shown around the app, after changing them. */
  refreshProfile: () => Promise<void>;
  /** Shows the owner interface; every owner action is re-checked in the database. */
  isPlatformOwner: boolean;
  /** Memberships could not be read, which is not the same as having none. */
  accountError: boolean;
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

async function fetchUserChapters(userId: string): Promise<UserChapter[]> {
  // Chapters the user cannot read (inactive ones) drop out of the inner join.
  const { data, error } = await supabase
    .from("chapter_memberships")
    .select("role, is_primary, chapters!inner(id, name, timezone)")
    .eq("user_id", userId)
    .eq("status", "active");
  if (error) throw new Error(error.message);
  return data
    .map((m) => ({ id: m.chapters.id, name: m.chapters.name, timezone: m.chapters.timezone, role: m.role, isPrimary: m.is_primary }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chapters, setChapters] = useState<UserChapter[]>([]);
  const [activeChapter, setActiveChapter] = useState<UserChapter | null>(null);
  const [isPlatformOwner, setIsPlatformOwner] = useState(false);
  const [accountError, setAccountError] = useState(false);
  const queryClient = useQueryClient();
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

  const applyChapters = useCallback((list: UserChapter[]) => {
    const next = pickChapter(list);
    setActiveChapterId(next?.id ?? null);
    setChapters(list);
    setActiveChapter(next);
  }, []);

  const refreshChapters = useCallback(async () => {
    if (!userId) return;
    const list = await fetchUserChapters(userId);
    applyChapters(list);
    queryClient.clear();
  }, [userId, applyChapters, queryClient]);

  const switchChapter = useCallback(
    (id: string) => {
      const next = chapters.find((c) => c.id === id);
      if (!next) return;
      setActiveChapterId(id);
      setActiveChapter(next);
      queryClient.clear();
    },
    [chapters, queryClient],
  );

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      applyChapters([]);
      setIsPlatformOwner(false);
      setLoadedUserId(null);
      queryClient.clear();
      return;
    }

    let cancelled = false;
    (async () => {
      const [profileRes, chaptersRes, ownerRes] = await Promise.all([
        fetchProfile(userId),
        fetchUserChapters(userId).catch((e: Error) => e),
        supabase.rpc("is_platform_owner"),
      ]);
      if (cancelled) return;
      if (profileRes.error) console.error("Error fetching profile:", profileRes.error.message);
      const failed = chaptersRes instanceof Error;
      if (failed) console.error("Error fetching chapters:", chaptersRes.message);
      setProfile(profileRes.data ?? null);
      setAccountError(failed);
      applyChapters(failed ? [] : chaptersRes);
      setIsPlatformOwner(ownerRes.data === true);
      setLoadedUserId(userId);
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, applyChapters, queryClient]);

  const loading = !sessionLoaded || (userId !== null && loadedUserId !== userId);

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${siteUrl()}/`,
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
      options: { emailRedirectTo: `${siteUrl()}/` },
    });
    return { error: error as Error | null };
  };

  const sendPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${siteUrl()}/reset-password`,
    });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    // Loaded on demand; a failure here must not keep someone signed in.
    await import("@/lib/push").then((m) => m.turnOffPush()).catch(() => undefined);
    await supabase.auth.signOut();
    setProfile(null);
    applyChapters([]);
    setIsPasswordRecovery(false);
  };

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    const { data } = await fetchProfile(userId);
    if (data) setProfile(data);
  }, [userId]);

  const completePasswordRecovery = useCallback(() => setIsPasswordRecovery(false), []);

  const roles = useMemo<UserRole[]>(() => (activeChapter ? [{ role: activeChapter.role }] : []), [activeChapter]);
  const hasRole = useCallback((role: AppRole) => roles.some((r) => r.role === role), [roles]);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        profile,
        roles,
        chapters,
        activeChapter,
        switchChapter,
        refreshChapters,
        refreshProfile,
        isPlatformOwner,
        accountError,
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
