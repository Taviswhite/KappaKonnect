import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

const CHOICES = [
  ["phone_public", "Show my phone to members", "E-Board and admins can always see it."],
  ["email_public", "Show my email to members", "E-Board and admins can always see it."],
  ["mentoring", "Open to mentoring", "Shown on your profile, so members know they can ask."],
] as const;
type Choice = (typeof CHOICES)[number][0];

// Only settings the database enforces are shown here; get_directory applies them.
export function PrivacySettingsCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["own-sharing", user?.id];
  const { data, isError } = useQuery({
    queryKey,
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("phone_public, email_public, mentoring").eq("user_id", user!.id).single();
      if (error) throw error;
      return data;
    },
  });
  const change = useMutation({
    mutationFn: async ({ key, on }: { key: Choice; on: boolean }) => {
      const { data, error } = await supabase.from("profiles").update({ [key]: on }).eq("user_id", user!.id).select("id");
      if (error) throw error;
      if (!data.length) throw new Error("not-permitted");
    },
    onMutate: ({ key, on }) => queryClient.setQueryData(queryKey, (old: object | undefined) => ({ ...old, [key]: on })),
    onSuccess: () => { toast.success("Saved"); void queryClient.invalidateQueries({ queryKey: ["directory"] }); },
    onError: () => { toast.error("Could not save"); void queryClient.invalidateQueries({ queryKey }); },
  });
  return (
    <Card className="glass-card">
      <CardHeader><CardTitle>Privacy</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        {isError && <p role="alert" className="text-sm text-destructive">Could not load your settings.</p>}
        {CHOICES.map(([key, label, hint]) => (
          <div key={key} className="flex items-center justify-between gap-4">
            <div className="space-y-0.5"><Label htmlFor={`share-${key}`}>{label}</Label><p className="text-sm text-muted-foreground">{hint}</p></div>
            <Switch id={`share-${key}`} checked={!!data?.[key]} disabled={!data || change.isPending} onCheckedChange={(on) => change.mutate({ key, on })} />
          </div>
        ))}
        <p className="text-sm text-muted-foreground">Your name, photo, line, committees and career details are visible to signed-in chapter members.</p>
      </CardContent>
    </Card>
  );
}
