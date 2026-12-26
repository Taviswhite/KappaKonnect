import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { resolveAvatarUrl } from "@/lib/utils";

/** A person's photo, or their initials when there is none or it cannot load. */
export function AlumniAvatar({ alum, className, fallbackText }: {
  alum: { full_name?: string | null; avatar_url?: string | null };
  className?: string;
  fallbackText?: string;
}) {
  const initials = fallbackText ?? (alum.full_name ?? "").split(/\s+/).filter(Boolean).map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return (
    <Avatar className={className}>
      <AvatarImage src={resolveAvatarUrl(alum.avatar_url)} alt="" className="object-cover object-[50%_20%]" />
      <AvatarFallback className="bg-muted font-semibold text-foreground">{initials}</AvatarFallback>
    </Avatar>
  );
}
