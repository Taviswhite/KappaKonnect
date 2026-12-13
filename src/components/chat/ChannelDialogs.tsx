import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { UserMinus, UserPlus, Users } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useMemberLookup } from "@/hooks/use-member-directory";
import { formatCrossingDisplay, resolveAvatarUrl } from "@/lib/utils";
import { MemberPicker } from "./MemberPicker";
import { channelKeys, channelSchema, type Channel, useChannelPermissions } from "./chat-data";

type ChannelFormData = z.infer<typeof channelSchema>;

interface DialogProps {
  channel: Channel;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditChannelDialog({ channel, open, onOpenChange }: DialogProps) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChannelFormData>({
    resolver: zodResolver(channelSchema),
    values: { name: channel.name, description: channel.description ?? "" },
  });

  const onSubmit = async (data: ChannelFormData) => {
    const { data: updated, error } = await supabase
      .from("channels")
      .update({ name: data.name, description: data.description?.trim() || null })
      .eq("id", channel.id)
      .select("id");
    if (error || !updated?.length) {
      toast.error(error?.code === "23505" ? "A channel with this name already exists" : "Couldn't update the channel.");
      return;
    }
    toast.success("Channel updated");
    queryClient.invalidateQueries({ queryKey: channelKeys.all });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Edit #{channel.name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="edit_channel_name">Channel Name</Label>
            <Input id="edit_channel_name" {...register("name")} maxLength={50} aria-invalid={!!errors.name} />
            {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit_channel_description">Description</Label>
            <Textarea id="edit_channel_description" {...register("description")} rows={3} maxLength={300} />
            {errors.description && <p className="text-sm text-destructive">{errors.description.message}</p>}
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="hero" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ChannelMembersDialog({ channel, open, onOpenChange }: DialogProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { canManage } = useChannelPermissions(channel);
  const { byUserId, isLoading: directoryLoading } = useMemberLookup({ enabled: open });
  const [adding, setAdding] = useState<Set<string>>(new Set());
  const [showPicker, setShowPicker] = useState(false);

  const { data: memberIds = [], isLoading, isError } = useQuery({
    queryKey: channelKeys.members(channel.id),
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("channel_members").select("user_id").eq("channel_id", channel.id);
      if (error) throw error;
      return (data ?? []).map((m) => m.user_id).filter((id): id is string => !!id);
    },
  });

  const memberSet = useMemo(() => new Set(memberIds), [memberIds]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: channelKeys.members(channel.id) });
    queryClient.invalidateQueries({ queryKey: ["my-channel-memberships"] });
  };

  const addMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from("channel_members")
        .insert(ids.map((user_id) => ({ channel_id: channel.id, user_id })));
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setAdding(new Set());
      setShowPicker(false);
      toast.success("Members added");
    },
    onError: () => toast.error("Couldn't add members."),
  });

  const removeMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase
        .from("channel_members")
        .delete()
        .eq("channel_id", channel.id)
        .eq("user_id", userId)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("not-permitted");
    },
    onSuccess: () => {
      invalidate();
      toast.success("Member removed");
    },
    onError: () => toast.error("Couldn't remove that member."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-5 h-5" aria-hidden="true" />
            Members of #{channel.name}
          </DialogTitle>
          {channel.is_private === false && (
            <DialogDescription>This is a public channel; every member of the chapter can read and post.</DialogDescription>
          )}
        </DialogHeader>

        {channel.is_private !== false && (
          <>
            {isLoading || directoryLoading ? (
              <p className="text-sm text-muted-foreground" role="status">
                Loading members...
              </p>
            ) : isError ? (
              <p className="text-sm text-destructive">Couldn't load members.</p>
            ) : memberIds.length === 0 ? (
              <p className="text-sm text-muted-foreground">No members yet.</p>
            ) : (
              <ul className="space-y-1">
                {memberIds.map((id) => {
                  const m = byUserId.get(id);
                  const crossing = m ? formatCrossingDisplay(m) : null;
                  const name = m?.full_name ?? "Former member";
                  return (
                    <li key={id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-secondary/50">
                      <Avatar className="w-8 h-8">
                        <AvatarImage src={resolveAvatarUrl(m?.avatar_url) || undefined} alt="" />
                        <AvatarFallback>{name[0]}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {name}
                          {id === channel.created_by && <span className="text-xs text-muted-foreground"> · creator</span>}
                          {id === user?.id && <span className="text-xs text-muted-foreground"> · you</span>}
                        </p>
                        {crossing && <p className="text-xs text-muted-foreground">{crossing}</p>}
                      </div>
                      {canManage && id !== channel.created_by && id !== user?.id && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${name}`}
                          disabled={removeMutation.isPending}
                          onClick={() => {
                            if (window.confirm(`Remove ${name} from #${channel.name}?`)) removeMutation.mutate(id);
                          }}
                        >
                          <UserMinus className="w-4 h-4" />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {canManage &&
              (showPicker ? (
                <div className="space-y-3 border-t border-border pt-3">
                  <MemberPicker idPrefix={`add-${channel.id}`} selected={adding} onChange={setAdding} exclude={memberSet} />
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setShowPicker(false)}>
                      Cancel
                    </Button>
                    <Button
                      variant="hero"
                      size="sm"
                      disabled={adding.size === 0 || addMutation.isPending}
                      onClick={() => addMutation.mutate([...adding])}
                    >
                      {addMutation.isPending ? "Adding..." : `Add ${adding.size || ""}`.trim()}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setShowPicker(true)}>
                  <UserPlus className="w-4 h-4 mr-2" aria-hidden="true" />
                  Add members
                </Button>
              ))}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
