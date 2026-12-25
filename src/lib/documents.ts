import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { activeChapterId } from "@/lib/active-chapter";

export type Folder = Tables<"document_folders">;
export type ChapterDocument = Tables<"documents"> & { document_signatures: { user_id: string; signed_at: string }[] };
export const FOLDER_ACCESS = { everyone: "Everyone, including alumni", members: "Current members", leaders: "E-Board only", committee: "One committee" } as const;

// What the storage bucket accepts.
export const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx";
const MAX = 25 * 1024 * 1024;
export function documentProblem(file: Pick<File, "name" | "size">): string | null {
  if (!DOCUMENT_ACCEPT.split(",").includes(`.${file.name.split(".").pop()?.toLowerCase()}`)) return "Use a PDF, Word, Excel, JPG or PNG file";
  return file.size > MAX ? "Files can be up to 25 MB" : null;
}
export function sizeLabel(bytes: string | null): string | null {
  const n = Number(bytes);
  return !bytes || Number.isNaN(n) ? bytes : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Folders and documents this person may open; the database decides which. */
export function useDocuments() {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["documents", activeChapter?.id],
    enabled: !!activeChapter,
    queryFn: async () => {
      const chapter = activeChapterId();
      const [folders, documents] = await Promise.all([
        supabase.from("document_folders").select("*").eq("chapter_id", chapter).order("name"),
        supabase.from("documents").select("*, document_signatures(user_id, signed_at)").eq("chapter_id", chapter).order("updated_at", { ascending: false }),
      ]);
      const error = folders.error ?? documents.error;
      if (error) throw error;
      return { folders: folders.data!, documents: documents.data as ChapterDocument[] };
    },
  });
}
