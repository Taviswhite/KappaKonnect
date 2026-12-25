import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Paperclip, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Task } from "@/lib/tasks";

const BUCKET = "task-files";
const ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,.txt,.csv,.docx,.xlsx,.pptx";
const MAX = 10 * 1024 * 1024;

export function TaskFiles({ task, canAdd, canManage }: { task: Task; canAdd: boolean; canManage: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data: files = [] } = useQuery({
    queryKey: ["task-files", task.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("task_files").select("*").eq("task_id", task.id).order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["task-files", task.id] }), queryClient.invalidateQueries({ queryKey: ["task-activity", task.id] })]);
  const add = async (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ACCEPT.split(",").includes(`.${ext}`)) return void toast.error("Use an image, PDF, text, Word, Excel or PowerPoint file");
    if (file.size > MAX) return void toast.error("Files can be up to 10 MB");
    setBusy(true);
    const path = `${task.chapter_id}/${task.id}/${crypto.randomUUID()}.${ext}`;
    const upload = await supabase.storage.from(BUCKET).upload(path, file);
    const saved = upload.error ? upload : await supabase.from("task_files").insert({ task_id: task.id, path, name: file.name.slice(-200) });
    if (saved.error && !upload.error) void supabase.storage.from(BUCKET).remove([path]);
    setBusy(false);
    if (saved.error) return void toast.error("Could not add the file");
    await refresh();
  };
  const open = async (path: string, name: string) => {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60, { download: name });
    if (error) return void toast.error("Could not open the file");
    window.location.assign(data.signedUrl);
  };
  const remove = async (id: string, path: string) => {
    // The file goes first: its own row is what allows removing it.
    const { error } = await supabase.storage.from(BUCKET).remove([path]);
    const row = error ? { error } : await supabase.from("task_files").delete().eq("id", id);
    if (row.error) toast.error("Could not remove the file");
    await refresh();
  };
  if (!files.length && !canAdd) return null;

  return (
    <section>
      <div className="flex min-h-11 items-center justify-between"><h2 className="text-base font-semibold">Files</h2>
        {canAdd && files.length < 20 && (
          <label className="flex h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
            <Paperclip className="h-4 w-4" aria-hidden="true" />{busy ? "Adding…" : "Add file"}
            <input type="file" accept={ACCEPT} disabled={busy} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void add(f); }} />
          </label>
        )}
      </div>
      <ul className="divide-y divide-border">
        {files.map((f) => (
          <li key={f.id} className="flex min-h-12 items-center gap-2">
            <button type="button" onClick={() => open(f.path, f.name)} className="min-h-11 min-w-0 flex-1 truncate text-left font-medium underline-offset-4 hover:underline">{f.name}</button>
            {(canManage || f.uploaded_by === user?.id) && <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground" aria-label={`Remove ${f.name}`} onClick={() => remove(f.id, f.path)}><Trash2 className="h-4 w-4" /></Button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
