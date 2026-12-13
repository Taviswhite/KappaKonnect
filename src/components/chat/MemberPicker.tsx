import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useMemberDirectory } from "@/hooks/use-member-directory";

interface MemberPickerProps {
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  exclude?: Set<string>;
  idPrefix: string;
}

export function MemberPicker({ selected, onChange, exclude, idPrefix }: MemberPickerProps) {
  const { data: members = [], isLoading, isError } = useMemberDirectory();
  const [search, setSearch] = useState("");

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => !exclude?.has(m.user_id) && (!q || m.full_name.toLowerCase().includes(q)));
  }, [members, search, exclude]);

  const toggle = (userId: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(userId);
    else next.delete(userId);
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <Input
        placeholder="Search members..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label="Search members"
      />
      <div className="max-h-48 overflow-y-auto rounded-md border border-border p-2 space-y-1">
        {isLoading ? (
          <p className="text-sm text-muted-foreground p-2">Loading members...</p>
        ) : isError ? (
          <p className="text-sm text-destructive p-2">Couldn't load the member list.</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-muted-foreground p-2">No members found.</p>
        ) : (
          visible.map((m) => {
            const id = `${idPrefix}-${m.user_id}`;
            return (
              <div key={m.user_id} className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-secondary/50">
                <Checkbox id={id} checked={selected.has(m.user_id)} onCheckedChange={(c) => toggle(m.user_id, c === true)} />
                <Label htmlFor={id} className="flex-1 cursor-pointer font-normal">
                  {m.full_name}
                </Label>
              </div>
            );
          })
        )}
      </div>
      {selected.size > 0 && <p className="text-xs text-muted-foreground">{selected.size} selected</p>}
    </div>
  );
}
