import { useState, type ReactNode } from "react";
import { Bell, Building2, Check, Info, LogOut, Plus, Settings, User } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AboutChapter } from "@/components/chapters/AboutChapter";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { useUnreadCount } from "@/lib/navigation";

/** The signed-in person's picture, with a dot while something is unread. */
export function AccountAvatar({ className }: { className?: string }) {
  const { profile } = useAuth();
  const unread = useUnreadCount();
  return (
    <span className="relative inline-flex">
      <AlumniAvatar alum={{ full_name: profile?.full_name, avatar_url: profile?.avatar_url }} className={className} />
      {unread > 0 && <span className="absolute right-0 top-0 h-3.5 w-3.5 rounded-full border-2 border-background bg-accent"><span className="sr-only">{unread} unread notifications</span></span>}
    </span>
  );
}

/** Profile, chapters, settings and signing out. `children` is the button that opens it. */
export function AccountMenu({ children }: { children: ReactNode }) {
  const { profile, chapters, activeChapter, switchChapter, isPlatformOwner, signOut } = useAuth();
  const unread = useUnreadCount();
  const navigate = useNavigate();
  const [about, setAbout] = useState(false);
  const item = "min-h-11 cursor-pointer gap-3";
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" sideOffset={12} className="w-64">
        <DropdownMenuLabel className="truncate">{profile?.full_name || "Account"}</DropdownMenuLabel>
        <DropdownMenuItem className={item} onSelect={() => navigate("/profile")}><User className="h-4 w-4" />Profile</DropdownMenuItem>
        <DropdownMenuItem className={item} onSelect={() => navigate("/notifications")}><Bell className="h-4 w-4" />Notifications{unread > 0 && <span className="ml-auto rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-foreground">{unread > 99 ? "99+" : unread}</span>}</DropdownMenuItem>
        <DropdownMenuItem className={item} onSelect={() => navigate("/settings")}><Settings className="h-4 w-4" />Settings</DropdownMenuItem>
        <DropdownMenuSeparator />
        {chapters.map((c) => (
          <DropdownMenuItem key={c.id} className={item} aria-current={c.id === activeChapter?.id ? "true" : undefined}
            onSelect={() => { if (c.id !== activeChapter?.id) { switchChapter(c.id); navigate("/"); } }}>
            <Check className={`h-4 w-4 ${c.id === activeChapter?.id ? "" : "invisible"}`} aria-hidden="true" /><span className="truncate">{c.name}</span>
          </DropdownMenuItem>
        ))}
        {activeChapter && <DropdownMenuItem className={item} onSelect={() => setAbout(true)}><Info className="h-4 w-4" />About the chapter</DropdownMenuItem>}
        <DropdownMenuItem className={item} onSelect={() => navigate("/join")}><Plus className="h-4 w-4" />Join a chapter</DropdownMenuItem>
        {isPlatformOwner && <DropdownMenuItem className={item} onSelect={() => navigate("/platform")}><Building2 className="h-4 w-4" />Manage chapters</DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem className={`${item} text-destructive`} onSelect={() => void signOut().then(() => navigate("/auth"))}><LogOut className="h-4 w-4" />Log out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {about && <AboutChapter onClose={() => setAbout(false)} />}
    </>
  );
}
