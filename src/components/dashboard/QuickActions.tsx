import { Camera, FolderOpen, QrCode } from "lucide-react";
import { Link } from "react-router-dom";
import { NewPostDialog } from "@/components/feed/NewPostDialog";

const TILE = "flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm font-medium transition-colors duration-200 hover:border-gold/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const ICON = "h-6 w-6 text-gold";

export function QuickActions() {
  return (
    <nav aria-label="Shortcuts" className="grid grid-cols-3 gap-3">
      <NewPostDialog><button type="button" className={TILE}><Camera className={ICON} aria-hidden="true" />Add photo</button></NewPostDialog>
      <Link to="/documents" className={TILE}><FolderOpen className={ICON} aria-hidden="true" />Documents</Link>
      <Link to="/scan" className={TILE}><QrCode className={ICON} aria-hidden="true" />Scan</Link>
    </nav>
  );
}
