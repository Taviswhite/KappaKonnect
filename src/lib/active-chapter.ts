// The chapter the app is currently showing. This only narrows what is
// requested; RLS decides what the signed-in user may actually read or write.
const STORAGE_KEY = "kc_active_chapter";

let current: string | null = null;

export function activeChapterId(): string {
  if (!current) throw new Error("No active chapter");
  return current;
}

export function setActiveChapterId(id: string | null) {
  current = id;
  if (id) window.localStorage.setItem(STORAGE_KEY, id);
}

export function pickChapter<T extends { id: string; isPrimary: boolean }>(chapters: T[]): T | null {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  return chapters.find((c) => c.id === saved) ?? chapters.find((c) => c.isPrimary) ?? chapters[0] ?? null;
}
