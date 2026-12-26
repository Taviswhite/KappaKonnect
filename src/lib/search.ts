/** True when every word typed appears somewhere, in any order and case. */
export function matches(term: string, words: (string | null | undefined)[]): boolean {
  const text = words.filter(Boolean).join(" ").toLowerCase();
  return term.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}
