import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DeleteAccount } from "@/components/account/DeleteAccount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

type JoinResult = { status: string; name?: string };

const ERRORS: Record<string, string> = {
  invalid: "That code isn't valid. Check it with your chapter.",
  rate_limited: "Too many attempts. Try again in an hour.",
  suspended: "Your membership in this chapter is suspended. Contact its leadership.",
};

const JoinChapter = () => {
  const { activeChapter, refreshChapters, signOut, isPlatformOwner } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc("join_chapter_with_code", { _join_code: code });
      if (rpcError) throw rpcError;
      const result = data as JoinResult;
      if (result.status === "pending") {
        setPendingName(result.name ?? "the chapter");
      } else if (result.status === "joined" || result.status === "already_member") {
        await refreshChapters();
        toast.success(result.status === "joined" ? `Joined ${result.name}` : `You're already in ${result.name}`);
        navigate("/", { replace: true });
      } else {
        setError(ERRORS[result.status] ?? "Couldn't join. Try again.");
      }
    } catch (err) {
      console.error("Join failed:", err);
      setError("Couldn't join. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        {pendingName ? (
          <div role="status" className="space-y-2">
            <h1 className="page-title">Request sent</h1>
            <p className="text-sm text-muted-foreground">{pendingName} needs to approve you.</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <h1 className="page-title">Join your chapter</h1>
            <div className="space-y-2">
              <Label htmlFor="join-code">Chapter code</Label>
              <Input
                id="join-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={20}
                className="h-12 text-lg tracking-widest"
                aria-invalid={!!error}
                aria-describedby={error ? "join-error" : undefined}
                required
              />
              {error && (
                <p id="join-error" role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>
            <Button type="submit" className="w-full h-11" disabled={submitting || !code.trim()}>
              {submitting ? "Joining…" : "Join"}
            </Button>
          </form>
        )}
        <div className="flex flex-wrap gap-2">
          {activeChapter && (
            <Button variant="ghost" className="h-11" onClick={() => navigate("/")}>
              Back to {activeChapter.name}
            </Button>
          )}
          {isPlatformOwner && (
            <Button variant="ghost" className="h-11" onClick={() => navigate("/platform")}>
              Manage chapters
            </Button>
          )}
          <Button variant="ghost" className="h-11" onClick={() => void signOut()}>
            Log out
          </Button>
          <DeleteAccount><Button variant="ghost" className="h-11 text-muted-foreground">Delete account</Button></DeleteAccount>
        </div>
      </div>
    </main>
  );
};

export default JoinChapter;
