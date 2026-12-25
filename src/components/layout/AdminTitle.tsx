import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

/** The heading of a page inside Administration, with the way back. */
export const AdminTitle = ({ children }: { children: string }) => (
  <div className="flex min-w-0 items-center">
    <Link to="/admin" aria-label="Administration" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-muted"><ArrowLeft className="h-5 w-5" /></Link>
    <h1 className="truncate text-2xl font-bold">{children}</h1>
  </div>
);
