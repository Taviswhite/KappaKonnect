import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, Check, LogOut, Plus, Settings, User } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { ProfileMenu } from "@/components/ui/profile-menu";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { profileSetup } from "@/lib/profile-setup";
import { cn } from "@/lib/utils";

/** The signed-in person's picture. */
export function AccountAvatar({ className }: { className?: string }) {
  const { profile } = useAuth();
  return <AlumniAvatar alum={{ full_name: profile?.full_name, avatar_url: profile?.avatar_url }} className={className} />;
}

/** Profile, chapters, settings and signing out. `children` is the button that opens it. */
export function AccountMenu({ children }: { children: ReactNode }) {
  const { user, profile, chapters, activeChapter, switchChapter, isPlatformOwner, signOut } = useAuth();
  const navigate = useNavigate();
  const { data: full } = useQuery({
    queryKey: ["own-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const setup = full && profileSetup(full);
  return (
    <ProfileMenu
      name={profile?.full_name || "Account"} email={profile?.email} avatar={<AccountAvatar className="h-11 w-11" />}
      setup={setup ? { ...setup, onContinue: () => navigate("/profile") } : undefined}
      groups={[
        [
          { id: "profile", label: "Profile", icon: <User />, onSelect: () => navigate("/profile") },
          { id: "settings", label: "Settings", icon: <Settings />, onSelect: () => navigate("/settings") },
        ],
        [
          ...chapters.map((c) => ({
            id: c.id, label: c.name, current: c.id === activeChapter?.id, icon: <Check className={cn(c.id !== activeChapter?.id && "invisible")} />,
            onSelect: () => { if (c.id !== activeChapter?.id) { switchChapter(c.id); navigate("/"); } },
          })),
          { id: "join", label: "Join a chapter", icon: <Plus />, onSelect: () => navigate("/join") },
          ...(isPlatformOwner ? [{ id: "platform", label: "Manage chapters", icon: <Building2 />, onSelect: () => navigate("/platform") }] : []),
        ],
        [{ id: "logout", label: "Log out", icon: <LogOut />, danger: true, onSelect: () => void signOut().then(() => navigate("/auth")) }],
      ]}
    >
      {children}
    </ProfileMenu>
  );
}
