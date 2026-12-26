import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import defaultLogo from "@/assets/app-mark.png";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { useChapterProfile } from "@/lib/chapter";
import { prepareImage, removeImages, toDataUrl, uploadImage } from "@/lib/media";

/** Name and university belong to the platform owner, so they are not here. */
export function AboutForm() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, logo } = useChapterProfile();
  const [file, setFile] = useState<{ file: File; preview: string } | null>(null);
  const [saving, setSaving] = useState(false);
  if (!data) return <div className="h-48 animate-pulse rounded-xl bg-muted/50" role="status" aria-label="Loading" />;

  // Shown as it will look, without its background.
  const choose = async (picked: File) => {
    try {
      const ready = await prepareImage(picked, true);
      setFile({ file: new File([ready], "logo.png", { type: "image/png" }), preview: await toDataUrl(ready) });
    } catch (err) {
      toast.error((err as Error).message);
    }
  };
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (k: string) => String(form.get(k) ?? "").trim() || null;
    setSaving(true);
    let uploaded: string | null = null;
    try {
      if (file) uploaded = await uploadImage(file.file, user!.id, true);
      const { data: saved, error } = await supabase.from("chapters").update({
        description: text("description"), location: text("location"), founded_year: text("founded") ? Number(text("founded")) : null, ...(uploaded ? { logo_url: uploaded } : {}),
      }).eq("id", activeChapterId()).select("id");
      if (error || !saved.length) throw new Error("Could not save");
      if (uploaded && data.logo_url) void removeImages([data.logo_url]);
      setFile(null);
      await queryClient.invalidateQueries({ queryKey: ["chapter-profile"] });
      toast.success("Saved");
    } catch (err) {
      if (uploaded) void removeImages([uploaded]);
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-center gap-4">
        <img src={file?.preview ?? logo ?? defaultLogo} alt="Chapter logo" className="h-16 w-16 shrink-0 object-contain" />
        <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
          <ImagePlus className="h-4 w-4" aria-hidden="true" />Change logo
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void choose(f); e.target.value = ""; }} />
        </label>
      </div>
      <div className="space-y-1.5"><Label htmlFor="about-description">About the chapter</Label><Textarea id="about-description" name="description" rows={4} maxLength={1000} defaultValue={data.description ?? ""} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="about-location">Location</Label><Input id="about-location" name="location" maxLength={150} defaultValue={data.location ?? ""} /></div>
        <div className="space-y-1.5"><Label htmlFor="about-founded">Year founded</Label><Input id="about-founded" name="founded" type="number" inputMode="numeric" min={1900} max={2100} defaultValue={data.founded_year ?? ""} /></div>
      </div>
      <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
    </form>
  );
}
