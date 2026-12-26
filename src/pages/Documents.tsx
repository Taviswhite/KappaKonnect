import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, FolderPlus, Lock, MoreVertical, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import { HomeList } from "@/components/dashboard/HomeSection";
import { FolderDialog, UploadDialog } from "@/components/documents/DocumentDialogs";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useCommittees } from "@/lib/committees";
import { useDirectory } from "@/lib/directory";
import { FOLDER_ACCESS, sizeLabel, useDocuments, type ChapterDocument, type Folder } from "@/lib/documents";
import { useCan } from "@/lib/permissions";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

const Documents = () => {
  const { user, activeChapter } = useAuth();
  const queryClient = useQueryClient();
  const managesAll = useCan("manage_documents");
  const { data, isLoading, isError, refetch } = useDocuments();
  const { data: people = [] } = useDirectory();
  const { data: committees = [] } = useCommittees();
  const [folderId, setFolderId] = useState<string | null>(null);
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [editing, setEditing] = useState<Folder | null>(null);
  const [removing, setRemoving] = useState<{ kind: "folder" | "document"; id: string; name: string; path?: string | null } | null>(null);
  const [signers, setSigners] = useState<ChapterDocument | null>(null);
  const folders = data?.folders ?? [];
  const folder = folders.find((f) => f.id === folderId);
  const runsFolder = !!folder && (managesAll || (folder.access === "committee" && !!committees.find((c) => c.id === folder.committee_id)?.committee_members.some((m) => m.user_id === user?.id && m.is_chair)));
  const term = search.trim().toLowerCase();
  const shown = data?.documents.filter((d) => (term ? d.name.toLowerCase().includes(term) : !folder || d.folder_id === folder.id));
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["documents"] }), queryClient.invalidateQueries({ queryKey: ["unsigned-documents"] })]);

  const open = async (d: ChapterDocument, download: boolean) => {
    // Opened first: a window opened after waiting is blocked as a pop-up on phones.
    const tab = download ? null : window.open("", "_blank");
    const { data: link, error } = await supabase.storage.from("documents").createSignedUrl(d.file_url!, 60, download ? { download: d.name } : undefined);
    if (error) { tab?.close(); return void toast.error("Could not open the file"); }
    if (tab) { tab.opener = null; tab.location.href = link.signedUrl; } else window.location.assign(link.signedUrl);
  };
  const sign = async (d: ChapterDocument) => {
    const { error } = await supabase.from("document_signatures").insert({ document_id: d.id, user_id: user!.id });
    if (error && error.code !== "23505") toast.error("Could not sign the document"); else toast.success("Signed");
    await refresh();
  };
  const update = async (id: string, row: TablesUpdate<"documents">) => {
    const { data: rows, error } = await supabase.from("documents").update(row).eq("id", id).select("id");
    if (error || !rows.length) toast.error("Could not update the document");
    await refresh();
  };
  const remove = async () => {
    const { kind, id, path } = removing!;
    setRemoving(null);
    const { data: rows, error } = await supabase.from(kind === "folder" ? "document_folders" : "documents").delete().eq("id", id).select("id");
    if (error || !rows.length) return void toast.error(`Could not delete the ${kind}`);
    if (path) void supabase.storage.from("documents").remove([path]);
    if (id === folderId) setFolderId(null);
    await refresh();
  };
  const members = people.filter((p) => p.key.startsWith("m:") && p.role !== "alumni");

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex min-h-11 items-center justify-end gap-2">
          <div className="flex gap-2">
            <FolderDialog><Button variant="outline" size="icon" className="h-11 w-11" aria-label="New folder"><FolderPlus className="h-5 w-5" /></Button></FolderDialog>
            <UploadDialog folders={folders} folderId={folderId}><Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Upload className="mr-2 h-4 w-4" />Upload</Button></UploadDialog>
          </div>
        </div>
        {folders.length > 0 && (
          <nav aria-label="Folders" className="-mx-3 flex gap-2 overflow-x-auto overscroll-x-contain px-3 [scrollbar-width:none]">
            {[null, ...folders].map((f) => (
              <button key={f?.id ?? "all"} type="button" aria-pressed={folderId === (f?.id ?? null)} onClick={() => { setFolderId(f?.id ?? null); setSearch(""); }}
                className={cn("flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors", folderId === (f?.id ?? null) ? "border-crimson bg-crimson text-crimson-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
                {f && f.access !== "everyone" && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}{f?.name ?? "All"}
              </button>
            ))}
          </nav>
        )}
        {folder && (
          <div className="flex min-h-11 items-center justify-between gap-2 text-sm text-muted-foreground">
            <p>{folder.access === "committee" ? `${committees.find((c) => c.id === folder.committee_id)?.name ?? "No"} committee` : FOLDER_ACCESS[folder.access as keyof typeof FOLDER_ACCESS]}</p>
            {(runsFolder || folder.created_by === user?.id) && <div className="flex">{runsFolder && <Button variant="ghost" className="h-11" onClick={() => setEditing(folder)}>Edit</Button>}<Button variant="ghost" className="h-11" onClick={() => setRemoving({ kind: "folder", id: folder.id, name: folder.name })}>Delete</Button></div>}
          </div>
        )}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" aria-label="Search documents" placeholder="Search documents" className="h-11 min-h-11 pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <HomeList items={shown} isLoading={isLoading} isError={isError} onRetry={refetch} empty={term ? "No matches" : "No documents"}>
          {(d) => {
            const signed = d.document_signatures.some((s) => s.user_id === user?.id);
            const mine = managesAll || d.created_by === user?.id;
            const detail = [d.file_type, sizeLabel(d.file_size), formatIn(d.updated_at, activeChapter!.timezone, { month: "short", day: "numeric", year: "numeric" }),
              d.visibility === "private" ? "Private" : null, d.requires_signature ? `${d.document_signatures.length} signed` : null].filter(Boolean).join(" · ");
            return (
              <div className="flex min-h-16 items-center gap-2 py-2">
                <FileText className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
                <button type="button" disabled={!d.file_url} onClick={() => open(d, false)} className="min-h-11 min-w-0 flex-1 text-left">
                  <span className="block truncate font-semibold">{d.name}</span><span className="block truncate text-sm text-muted-foreground">{d.file_url ? detail : "No file attached"}</span>
                </button>
                {d.requires_signature && (signed ? <span className="shrink-0 text-sm font-medium text-muted-foreground">Signed</span> : <Button variant="outline" className="h-11 shrink-0" onClick={() => sign(d)}>Sign</Button>)}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Options for ${d.name}`}><MoreVertical className="h-5 w-5" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-[190px]">
                    {d.file_url && <DropdownMenuItem className="min-h-11" onSelect={() => open(d, true)}>Download</DropdownMenuItem>}
                    {managesAll && <DropdownMenuItem className="min-h-11" onSelect={() => update(d.id, { requires_signature: !d.requires_signature })}>{d.requires_signature ? "Stop asking for signatures" : "Ask for signatures"}</DropdownMenuItem>}
                    {managesAll && d.requires_signature && <DropdownMenuItem className="min-h-11" onSelect={() => setSigners(d)}>Who has signed</DropdownMenuItem>}
                    {mine && <DropdownMenuItem className="min-h-11 text-destructive" onSelect={() => setRemoving({ kind: "document", id: d.id, name: d.name, path: d.file_url })}>Delete</DropdownMenuItem>}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            );
          }}
        </HomeList>
      </div>
      {editing && <FolderDialog folder={editing} onClose={() => setEditing(null)} />}
      <Dialog open={!!signers} onOpenChange={(o) => !o && setSigners(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{signers?.name}</DialogTitle><DialogDescription>{signers?.document_signatures.length} signed</DialogDescription></DialogHeader>
          <ul className="divide-y divide-border">{members.map((p) => {
            const s = signers?.document_signatures.find((x) => x.user_id === p.user_id);
            return <li key={p.key} className="flex min-h-11 items-center justify-between gap-3"><span className="truncate">{p.full_name}</span><span className={cn("shrink-0 text-sm", s ? "text-foreground" : "text-muted-foreground")}>{s ? formatIn(s.signed_at, activeChapter!.timezone, { month: "short", day: "numeric" }) : "Not signed"}</span></li>;
          })}</ul>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete {removing?.name}?</AlertDialogTitle><AlertDialogDescription>{removing?.kind === "folder" ? "Its documents are kept, but outside the folder everyone they are shared with can open them." : "The file and its signatures are deleted. This cannot be undone."}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
};

export default Documents;
