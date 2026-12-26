import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Crop, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Picture } from "@/components/members/Leadership";
import { PhotoEditor } from "@/components/profile/PhotoEditor";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { personById, positionLabel, useDirectory, type Person } from "@/lib/directory";
import { prepareImage } from "@/lib/media";

const PREFIX = "/avatars/";
const files = () => supabase.storage.from("avatars");
/** The whole picture, so it can be framed again. Kept apart because profile photos are public and what was cropped out is not. */
const originals = () => supabase.storage.from("avatar-originals");
/** `<id>_<time>.jpg` is the framed photo and `<id>.jpg` its original. */
const originalOf = (path: string) => `${path.replace(/(_[^/_]*)?\.jpg$/, "")}.jpg`;

/** The signed-in person's own photo, large, with what can be done to it. */
export function ProfilePhoto() {
  const { user, profile, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const { data: people = [] } = useDirectory();
  const [busy, setBusy] = useState(false);
  /** The picture being framed. `stored` is set when it is the one already kept. */
  const [editing, setEditing] = useState<{ picture: Blob; stored?: string } | null>(null);
  const folder = `${user!.id}/`;
  // Only a file of one's own; older shared ones are left alone.
  const own = profile?.avatar_url?.startsWith(PREFIX + folder) ? profile.avatar_url.slice(PREFIX.length) : null;
  const me = personById(people, user!.id);
  const position = me && positionLabel(me);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const point = async (path: string | null) => {
    const { data, error } = await supabase.from("profiles").update({ avatar_url: path && PREFIX + path }).eq("user_id", user!.id).select("id");
    if (error || !data.length) throw new Error("Could not save your photo");
    await refreshProfile();
    await Promise.all([["directory"], ["own-profile"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
  const upload = async (to: ReturnType<typeof files>, path: string, blob: Blob) => {
    const { error } = await to.upload(path, blob, { contentType: "image/jpeg" });
    if (error) throw new Error("Could not upload your photo");
  };

  const forget = (path: string, whole: boolean) => {
    void files().remove([path]);
    if (whole) void originals().remove([originalOf(path)]);
  };

  const choose = (file: File) => attempt(async () => setEditing({ picture: await prepareImage(file, false, 1800) }));
  const adjust = () => attempt(async () => {
    const original = originalOf(own!);
    const kept = await originals().download(original);
    if (kept.data) return setEditing({ picture: kept.data, stored: original });
    // Added before the whole picture was kept: what is there is all there is.
    const { data, error } = await files().download(own!);
    if (error) throw new Error("Could not open your photo");
    setEditing({ picture: data });
  });
  const save = (photo: Blob) => attempt(async () => {
    const { picture, stored } = editing!;
    const id = stored ? stored.slice(0, -".jpg".length) : folder + crypto.randomUUID();
    // A new name each time, or a phone would go on showing the one it remembers.
    const path = `${id}_${Date.now().toString(36)}.jpg`;
    try {
      await upload(files(), path, photo);
      if (!stored) await upload(originals(), originalOf(path), picture);
      await point(path);
    } catch (e) {
      void files().remove([path]);
      if (!stored) void originals().remove([originalOf(path)]);
      throw e;
    }
    if (own) forget(own, !stored);
    setEditing(null);
    toast.success("Photo saved");
  });
  const remove = () => attempt(async () => {
    await point(null);
    if (own) forget(own, true);
    toast.success("Photo removed");
  });

  const picker = (
    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} aria-label={profile?.avatar_url ? "Change photo" : "Add photo"}
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void choose(f); }} />
  );
  return (
    <section aria-label="Your photo" className="space-y-3">
      <div className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-3xl border border-border">
        <Picture person={{ full_name: profile?.full_name ?? "", avatar_url: profile?.avatar_url ?? null } as Person} className="h-full w-full text-7xl" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-5 pb-5 pt-24 text-white">
          <h2 className="break-words text-2xl font-bold">{profile?.full_name || "Member"}</h2>
          {position && <p className="mt-0.5 text-white/85">{position}</p>}
        </div>
      </div>
      <div className="mx-auto flex max-w-sm gap-2">
        <Button asChild variant="secondary" className="h-12 flex-1 cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"><label><Camera />{profile?.avatar_url ? "Change" : "Add photo"}{picker}</label></Button>
        {own && <Button variant="secondary" className="h-12 flex-1" disabled={busy} onClick={() => void adjust()}><Crop />Adjust</Button>}
        {profile?.avatar_url && <Button variant="secondary" size="icon" className="h-12 w-12 shrink-0 text-muted-foreground" aria-label="Remove photo" disabled={busy} onClick={() => void remove()}><Trash2 /></Button>}
      </div>
      {editing && <PhotoEditor picture={editing.picture} busy={busy} onSave={(b) => void save(b)} onClose={() => setEditing(null)} />}
    </section>
  );
}
