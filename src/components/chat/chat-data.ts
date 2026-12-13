import { useEffect } from "react";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useAuth } from "@/contexts/AuthContext";

export type Channel = Database["public"]["Tables"]["channels"]["Row"];
export type ChatMessage = Database["public"]["Tables"]["messages"]["Row"];

export const channelSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Channel name is required")
    .max(50, "Channel name must be 50 characters or fewer")
    .regex(/^[a-z0-9-]+$/, "Only lowercase letters, numbers, and hyphens allowed"),
  description: z.string().max(300, "Description must be 300 characters or fewer").optional(),
});

export const CHAT_ATTACHMENT_BUCKET = "chat-attachments";
export const CHAT_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const CHAT_ATTACHMENT_ACCEPT = "image/jpeg,image/png,image/gif,image/webp,application/pdf,.doc,.docx";
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export const channelKeys = {
  all: ["channels"] as const,
  memberships: (userId: string | undefined) => ["my-channel-memberships", userId] as const,
  members: (channelId: string) => ["channel-members", channelId] as const,
  messages: (channelId: string | null) => ["messages", channelId] as const,
};

export function useChannels() {
  return useQuery({
    queryKey: channelKeys.all,
    queryFn: async () => {
      const { data, error } = await supabase.from("channels").select("*").order("created_at", { ascending: true });
      if (error) throw error;
      return [...(data ?? [])].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned));
    },
  });
}

export function useMyChannelMemberships() {
  const { user } = useAuth();
  return useQuery({
    queryKey: channelKeys.memberships(user?.id),
    enabled: !!user,
    queryFn: async () => {
      if (!user) return new Set<string>();
      const { data, error } = await supabase.from("channel_members").select("channel_id").eq("user_id", user.id);
      if (error) throw error;
      return new Set((data ?? []).map((m) => m.channel_id).filter((id): id is string => !!id));
    },
  });
}

export function useChannelPermissions(channel: Channel | undefined) {
  const { user, hasRole } = useAuth();
  const { data: memberships } = useMyChannelMemberships();
  const isOfficer = hasRole("admin") || hasRole("e_board");
  const isCreator = !!user && !!channel && channel.created_by === user.id;
  const isMember = !!channel && !!memberships?.has(channel.id);
  return {
    canManage: isCreator || isOfficer,
    canDelete: isCreator || hasRole("admin"),
    canLeave: isMember && !isCreator,
    canRead: !!channel && (channel.is_private === false || isCreator || isMember),
    isCreator,
    isMember,
  };
}

export function useChannelMessages(channelId: string | null) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: channelKeys.messages(channelId),
    enabled: !!channelId,
    queryFn: async () => {
      if (!channelId) return [];
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("channel_id", channelId)
        .order("created_at", { ascending: true })
        .limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!channelId) return;
    const subscription = supabase
      .channel(`messages:${channelId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `channel_id=eq.${channelId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: channelKeys.messages(channelId) });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(subscription);
    };
  }, [channelId, queryClient]);

  return query;
}

export function validateAttachment(file: File): string | null {
  if (file.size > CHAT_ATTACHMENT_MAX_BYTES) return "Files must be 10 MB or smaller.";
  if (!ALLOWED_MIME.has(file.type)) return "Only images, PDFs and Word documents can be attached.";
  return null;
}

export function attachmentPath(channelId: string, userId: string, fileName: string): string {
  const safe = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.{2,}/g, ".").slice(-120) || "file";
  return `${channelId}/${userId}/${crypto.randomUUID()}-${safe}`;
}

export async function openAttachment(path: string) {
  const { data, error } = await supabase.storage.from(CHAT_ATTACHMENT_BUCKET).createSignedUrl(path, 60);
  if (error || !data?.signedUrl) throw error ?? new Error("Could not open attachment");
  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
}
