/** Text someone typed, with its https addresses tappable and shown as just the site's name. */
export function LinkedText({ children }: { children: string }) {
  return children.split(/(https:\/\/[^\s<>"]+)/).map((part, i) => {
    if (i % 2 === 0) return part;
    const site = URL.canParse?.(part) ? new URL(part).hostname.replace(/^www\./, "") : part;
    return <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="font-medium text-brand underline underline-offset-4">{site}</a>;
  });
}
