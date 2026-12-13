import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Hash, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { MemberPicker } from "@/components/chat/MemberPicker";
import { channelKeys, channelSchema } from "@/components/chat/chat-data";

type ChannelFormData = z.infer<typeof channelSchema>;

interface CreateChannelDialogProps {
  children: React.ReactNode;
  onChannelCreated?: (channelId: string) => void;
}

export function CreateChannelDialog({ children, onChannelCreated }: CreateChannelDialogProps) {
  const [open, setOpen] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [members, setMembers] = useState<Set<string>>(new Set());
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<ChannelFormData>({ resolver: zodResolver(channelSchema) });

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      reset({ name: "", description: "" });
      setIsPrivate(false);
      setMembers(new Set());
    }
  };

  const onSubmit = async (data: ChannelFormData) => {
    if (!user) {
      toast.error("You must be logged in to create a channel");
      return;
    }

    const { data: created, error } = await supabase
      .from("channels")
      .insert({
        name: data.name,
        description: data.description?.trim() || null,
        created_by: user.id,
        is_private: isPrivate,
      })
      .select("id")
      .single();

    if (error || !created) {
      toast.error(error?.code === "23505" ? "A channel with this name already exists" : "Failed to create channel. Please try again.");
      return;
    }

    if (isPrivate) {
      const rows = [user.id, ...members].filter((id, i, all) => all.indexOf(id) === i).map((user_id) => ({
        channel_id: created.id,
        user_id,
      }));
      const { error: memberError } = await supabase.from("channel_members").insert(rows);
      if (memberError) {
        toast.warning("Channel created, but some members could not be added. Add them from the members list.");
      }
    }

    toast.success(`Channel #${data.name} created!`);
    queryClient.invalidateQueries({ queryKey: channelKeys.all });
    queryClient.invalidateQueries({ queryKey: ["my-channel-memberships"] });
    setOpen(false);
    onChannelCreated?.(created.id);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[440px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isPrivate ? <Lock className="w-5 h-5" aria-hidden="true" /> : <Hash className="w-5 h-5" aria-hidden="true" />}
            Create Channel
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="channel_name">Channel Name *</Label>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground" aria-hidden="true">
                #
              </span>
              <Input
                id="channel_name"
                {...register("name")}
                placeholder="general"
                maxLength={50}
                aria-invalid={!!errors.name}
                aria-describedby="channel_name_hint"
                className={errors.name ? "border-destructive" : ""}
              />
            </div>
            {errors.name ? (
              <p id="channel_name_hint" className="text-sm text-destructive">
                {errors.name.message}
              </p>
            ) : (
              <p id="channel_name_hint" className="text-xs text-muted-foreground">
                Use lowercase letters, numbers, and hyphens only
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="channel_description">Description (Optional)</Label>
            <Textarea
              id="channel_description"
              {...register("description")}
              placeholder="What is this channel about?"
              rows={3}
              maxLength={300}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <Label htmlFor="channel_private">Private channel</Label>
              <p className="text-xs text-muted-foreground">Only people you add can read and post.</p>
            </div>
            <Switch id="channel_private" checked={isPrivate} onCheckedChange={setIsPrivate} />
          </div>

          {isPrivate && (
            <div className="space-y-2">
              <Label>Add members</Label>
              <MemberPicker
                idPrefix="new-channel-member"
                selected={members}
                onChange={setMembers}
                exclude={user ? new Set([user.id]) : undefined}
              />
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="hero" disabled={isSubmitting}>
              {isSubmitting ? "Creating..." : "Create Channel"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
