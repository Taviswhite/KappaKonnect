import { Camera, FolderOpen, QrCode } from "lucide-react";
import { Link } from "react-router-dom";
import { NewPostDialog } from "@/components/feed/NewPostDialog";
import { useUnsignedCount } from "@/lib/navigation";

const TILE = "flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm font-medium transition-colors duration-200 hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const ICON = "h-6 w-6 text-brand";

export function QuickActions() {
  const unsigned = useUnsignedCount();
  return (
    <nav aria-label="Shortcuts" className="grid grid-cols-3 gap-3">
      <NewPostDialog><button type="button" className={TILE}><Camera className={ICON} aria-hidden="true" />Add photo</button></NewPostDialog>
      <Link to="/documents" className={TILE}>
        <span className="relative">
          <FolderOpen className={ICON} aria-hidden="true" />
          {unsigned > 0 && <span aria-hidden="true" className="absolute -right-3 -top-2 min-w-[18px] rounded-full bg-accent px-1 text-center text-[11px] font-semibold leading-[18px] text-accent-foreground">{unsigned > 99 ? "99+" : unsigned}</span>}
        </span>
        <span>Documents{unsigned > 0 && <span className="sr-only">, {unsigned} to sign</span>}</span>
      </Link>
      <Link to="/scan" className={TILE}><QrCode className={ICON} aria-hidden="true" />Scan</Link>
    </nav>
  );
}
