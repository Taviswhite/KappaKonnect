import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { MEMBER_DIRECTORY_QUERY_KEY } from "@/hooks/use-member-directory";

// Only settings the server actually enforces are shown as switches. Visibility
// rules come from get_member_directory(): email is masked for everyone except
// E-Board/admins; phone is shown to members only when phone_public is true.
export function PrivacySettingsCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["own-phone-visibility", user?.id];

  const { data: phonePublic, isLoading, isError } = useQuery({
    queryKey,
    enabled: !!user,
    queryFn: async () => {
      if (!user) return false;
      const { data, error } = await supabase.from("profiles").select("phone_public").eq("user_id", user.id).single();
      if (error) throw error;
      return data.phone_public;
    },
  });

  const mutation = useMutation({
    mutationFn: async (next: boolean) => {
      if (!user) throw new Error("Not signed in");
      const { data, error } = await supabase
        .from("profiles")
        .update({ phone_public: next })
        .eq("user_id", user.id)
        .select("phone_public");
      if (error) throw error;
      if (!data?.length) throw new Error("not-permitted");
    },
    onMutate: async (next) => {
      queryClient.setQueryData(queryKey, next);
    },
    onSuccess: (_d, next) => {
      queryClient.invalidateQueries({ queryKey: MEMBER_DIRECTORY_QUERY_KEY });
      toast.success(next ? "Members can now see your phone number" : "Your phone number is now hidden from members");
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey });
      toast.error("Couldn't update your phone visibility.");
    },
  });

  return (
    <Card className="glass-card border-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary" aria-hidden="true" />
          Privacy Settings
        </CardTitle>
        <CardDescription>Control what other members can see</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-secondary/20">
          <div className="space-y-0.5">
            <Label htmlFor="privacy_phone_public">Show phone number to members</Label>
            <p className="text-sm text-muted-foreground">E-Board and admins can always see it.</p>
          </div>
          <Switch
            id="privacy_phone_public"
            checked={!!phonePublic}
            disabled={isLoading || isError || mutation.isPending}
            onCheckedChange={(checked) => mutation.mutate(checked)}
          />
        </div>
        {isError && <p className="text-sm text-destructive">Couldn't load your privacy settings.</p>}
        <div className="p-4 rounded-xl bg-secondary/20 space-y-1">
          <p className="text-sm font-medium">Email address</p>
          <p className="text-sm text-muted-foreground">Visible only to E-Board and admins.</p>
        </div>
        <div className="p-4 rounded-xl bg-secondary/20 space-y-1">
          <p className="text-sm font-medium">Profile</p>
          <p className="text-sm text-muted-foreground">
            Your name, photo, line, committee and career details are visible to signed-in chapter members.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
