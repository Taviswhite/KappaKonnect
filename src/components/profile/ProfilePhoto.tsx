import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { prepareImage } from "@/lib/media";

const PREFIX = "/avatars/";

/** The signed-in person's own photo. Choosing one saves it at once. */
export function ProfilePhoto() {
  const { user, profile, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const folder = `${user!.id}/`;

  const save = async (file: File | null) => {
    setBusy(true);
    let added: string | null = null;
    try {
      if (file) {
        const path = `${folder}${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from("avatars").upload(path, await prepareImage(file, false, 1000), { contentType: "image/jpeg" });
        if (error) throw new Error("Could not upload your photo");
        added = path;
      }
      const { data, error } = await supabase.from("profiles").update({ avatar_url: added && PREFIX + added }).eq("user_id", user!.id).select("id");
      if (error || !data.length) throw new Error("Could not save your photo");
      // Only a file of one's own; older shared ones are left alone.
      const old = profile?.avatar_url?.startsWith(PREFIX + folder) ? profile.avatar_url.slice(PREFIX.length) : null;
      if (old) void supabase.storage.from("avatars").remove([old]);
      await refreshProfile();
      await Promise.all([["directory"], ["own-profile"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      toast.success(file ? "Photo updated" : "Photo removed");
    } catch (e) {
      if (added) void supabase.storage.from("avatars").remove([added]);
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <label className="group relative cursor-pointer rounded-full has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
        <AlumniAvatar alum={{ full_name: profile?.full_name, avatar_url: profile?.avatar_url }} className="h-28 w-28 border-4 border-background text-3xl sm:h-32 sm:w-32" />
        <span aria-hidden="true" className="absolute bottom-0 right-0 flex h-10 w-10 items-center justify-center rounded-full border-2 border-background bg-crimson text-crimson-foreground">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        </span>
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} aria-label={profile?.avatar_url ? "Change photo" : "Add photo"}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void save(f); }} />
      </label>
      {profile?.avatar_url && <Button type="button" variant="ghost" size="sm" className="h-11 text-muted-foreground" disabled={busy} onClick={() => void save(null)}><Trash2 />Remove photo</Button>}
    </div>
  );
}
