import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { useCommittees } from "@/lib/committees";
import { DOCUMENT_ACCEPT, FOLDER_ACCESS, documentProblem, type Folder } from "@/lib/documents";
import { useCan } from "@/lib/permissions";

const selectClass = "h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";
const primary = "h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90";
const ROLES = { e_board: "E-Board", committee_chairman: "Committee chairs", member: "Members", alumni: "Alumni" };

function Shell({ children, title, open, setOpen, body }: { children?: ReactNode; title: string; open: boolean; setOpen: (open: boolean) => void; body: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="sr-only">Details</DialogDescription></DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

function FolderForm({ folder, onDone }: { folder?: Folder; onDone: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const managesAll = useCan("manage_documents");
  const { data: committees = [] } = useCommittees();
  const chaired = committees.filter((c) => managesAll || c.committee_members.some((m) => m.user_id === user!.id && m.is_chair));
  const { register, handleSubmit, watch, formState: { isSubmitting } } = useForm({ defaultValues: { name: folder?.name ?? "", access: folder?.access ?? "everyone", committee_id: folder?.committee_id ?? "" } });
  const access = watch("access");
  const options = Object.entries(FOLDER_ACCESS).filter(([key]) => key === folder?.access || key === "everyone" || (key === "committee" ? chaired.length > 0 : managesAll));
  const save = handleSubmit(async (v) => {
    const row = { name: v.name.trim(), access: v.access, committee_id: v.access === "committee" ? v.committee_id || null : null };
    const { data, error } = folder ? await supabase.from("document_folders").update(row).eq("id", folder.id).select("id") : await supabase.from("document_folders").insert({ ...row, chapter_id: activeChapterId(), created_by: user!.id }).select("id");
    if (error || !data.length) return void toast.error(error?.code === "22023" ? error.message : "Could not save the folder");
    await queryClient.invalidateQueries({ queryKey: ["documents"] });
    onDone();
  });
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="space-y-1.5"><Label htmlFor="folder-name">Name</Label><Input id="folder-name" className="h-11" maxLength={100} required {...register("name")} /></div>
      <div className="space-y-1.5"><Label htmlFor="folder-access">Who can open it</Label><select id="folder-access" className={selectClass} {...register("access")}>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      {access === "committee" && <div className="space-y-1.5"><Label htmlFor="folder-committee">Committee</Label><select id="folder-committee" required className={selectClass} {...register("committee_id")}><option value="">Choose a committee</option>{chaired.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>}
      <Button type="submit" disabled={isSubmitting || !watch("name").trim()} className={primary}>{isSubmitting ? "Saving…" : folder ? "Save" : "Add folder"}</Button>
    </form>
  );
}

export function FolderDialog({ children, folder, onClose }: { children?: ReactNode; folder?: Folder; onClose?: () => void }) {
  const [open, setOpen] = useState(!children);
  const change = (next: boolean) => { setOpen(next); if (!next) onClose?.(); };
  return <Shell title={folder ? "Edit folder" : "New folder"} open={open} setOpen={change} body={<FolderForm folder={folder} onDone={() => change(false)} />}>{children}</Shell>;
}

function UploadForm({ folders, folderId, onDone }: { folders: Folder[]; folderId: string | null; onDone: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const managesAll = useCan("manage_documents");
  const { data: committees = [] } = useCommittees();
  const [file, setFile] = useState<File | null>(null);
  const [folder, setFolder] = useState(folderId ?? "");
  const [visibility, setVisibility] = useState("");
  const [roles, setRoles] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const inside = folders.find((f) => f.id === folder);
  const runs = inside?.access === "committee" && !!committees.find((c) => c.id === inside.committee_id)?.committee_members.some((m) => m.user_id === user!.id && m.is_chair);
  const canPublish = managesAll || runs;
  const chosen = visibility || (canPublish ? "public" : "private");
  const save = async () => {
    setBusy(true);
    const path = `${user!.id}/${Date.now()}_${file!.name.replace(/[^a-zA-Z0-9.-]/g, "_").slice(-100)}`;
    const upload = await supabase.storage.from("documents").upload(path, file!);
    // Nothing is listed until its file is really there.
    const saved = upload.error ? upload : await supabase.from("documents").insert({
      chapter_id: activeChapterId(), name: name.trim(), file_type: file!.name.split(".").pop()!.toUpperCase(), file_size: String(file!.size), file_url: path, folder_id: folder || null, created_by: user!.id,
      visibility: chosen, shared_with_roles: chosen === "shared" ? roles : null,
    });
    if (saved.error && !upload.error) void supabase.storage.from("documents").remove([path]);
    setBusy(false);
    if (saved.error) return void toast.error("Could not upload the document");
    await queryClient.invalidateQueries({ queryKey: ["documents"] });
    toast.success("Document added");
    onDone();
  };
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="space-y-1.5"><Label htmlFor="doc-file">File</Label>
        <Input id="doc-file" type="file" accept={DOCUMENT_ACCEPT} className="h-11 pt-2" onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          const problem = f && documentProblem(f);
          if (problem) { toast.error(problem); e.target.value = ""; return setFile(null); }
          setFile(f);
          if (f && !name) setName(f.name.replace(/\.[^.]+$/, ""));
        }} /></div>
      <div className="space-y-1.5"><Label htmlFor="doc-name">Name</Label><Input id="doc-name" className="h-11" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="space-y-1.5"><Label htmlFor="doc-folder">Folder</Label><select id="doc-folder" className={selectClass} value={folder} onChange={(e) => { setFolder(e.target.value); setVisibility(""); }}><option value="">No folder</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
      <div className="space-y-1.5"><Label htmlFor="doc-visibility">Who can see it</Label>
        <select id="doc-visibility" className={selectClass} value={chosen} onChange={(e) => setVisibility(e.target.value)}>{canPublish && <option value="public">{inside ? `Everyone who can open ${inside.name}` : "Everyone in the chapter"}</option>}<option value="shared">Certain roles</option><option value="private">Only me and chapter leaders</option></select></div>
      {chosen === "shared" && <fieldset className="rounded-md border border-border px-3"><legend className="sr-only">Roles</legend>{Object.entries(ROLES).map(([k, l]) => (
        <label key={k} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[hsl(var(--crimson))]" checked={roles.includes(k)} onChange={(e) => setRoles((r) => (e.target.checked ? [...r, k] : r.filter((x) => x !== k)))} />{l}</label>))}</fieldset>}
      <Button type="submit" disabled={busy || !file || !name.trim() || (chosen === "shared" && !roles.length)} className={primary}>{busy ? "Uploading…" : "Upload"}</Button>
    </form>
  );
}

export function UploadDialog({ children, folders, folderId }: { children: ReactNode; folders: Folder[]; folderId: string | null }) {
  const [open, setOpen] = useState(false);
  return <Shell title="Upload a document" open={open} setOpen={setOpen} body={<UploadForm folders={folders} folderId={folderId} onDone={() => setOpen(false)} />}>{children}</Shell>;
}
