import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { RenameDialog } from "@/components/chapters/RenameDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { useTitles } from "@/lib/titles";

/** The chapter's own list of titles, in the order they rank. */
export function Titles() {
  const queryClient = useQueryClient();
  const { data: titles, isError, refetch } = useTitles();
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const run = async (action: PromiseLike<{ error: { code?: string } | null }>) => {
    const { error } = await action;
    if (error) toast.error(error.code === "23505" ? "That title is already on the list" : "Could not save");
    await Promise.all([["titles"], ["directory"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    return !error;
  };
  const raise = (i: number) => {
    const ids = titles!.map((t) => t.id);
    [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
    return run(supabase.rpc("order_titles", { _chapter_id: activeChapterId(), _ids: ids }));
  };
  if (isError) return <div role="alert" className="flex items-center justify-between"><p>Could not load titles</p><Button variant="outline" onClick={() => refetch()}>Retry</Button></div>;
  return (
    <div className="space-y-3">
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(supabase.from("chapter_titles").insert({ chapter_id: activeChapterId(), name: name.trim(), position: (titles?.length ?? 0) + 1 }))) setName(""); }}>
        <Input aria-label="New title" placeholder="New title" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="outline" className="h-11" disabled={!name.trim()}><Plus className="mr-1 h-4 w-4" />Add</Button>
      </form>
      {!!titles?.length && (
        <>
          <ol className="panel divide-y divide-border">
            {titles.map((t, i) => (
              <li key={t.id} className="flex min-h-14 items-center pl-4">
                <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                {i > 0 && <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground" aria-label={`Move ${t.name} up`} onClick={() => raise(i)}><ArrowUp /></Button>}
                <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground" aria-label={`Rename ${t.name}`} onClick={() => setRenaming(t)}><Pencil /></Button>
                <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground" aria-label={`Remove ${t.name}`} onClick={() => run(supabase.from("chapter_titles").delete().eq("id", t.id))}><Trash2 /></Button>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">The first title heads the Members page. Renaming one updates whoever holds it.</p>
        </>
      )}
      {renaming && <RenameDialog what="title" name={renaming.name} onClose={() => setRenaming(null)} onSave={(next) => run(supabase.from("chapter_titles").update({ name: next }).eq("id", renaming.id))} />}
    </div>
  );
}
