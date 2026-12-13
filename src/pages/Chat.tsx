import { useEffect, useMemo, useRef, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowLeft,
  Edit,
  FileText,
  Hash,
  Lock,
  LogOut,
  MoreVertical,
  Paperclip,
  Pin,
  PinOff,
  Search,
  Send,
  Smile,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { cn, resolveAvatarUrl } from "@/lib/utils";
import { CreateChannelDialog } from "@/components/dialogs/CreateChannelDialog";
import { ChannelMembersDialog, EditChannelDialog } from "@/components/chat/ChannelDialogs";
import {
  CHAT_ATTACHMENT_ACCEPT,
  CHAT_ATTACHMENT_BUCKET,
  attachmentPath,
  channelKeys,
  openAttachment,
  type Channel,
  useChannelMessages,
  useChannelPermissions,
  useChannels,
  validateAttachment,
} from "@/components/chat/chat-data";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatDistanceToNow } from "date-fns";
import { useMemberLookup } from "@/hooks/use-member-directory";

const QUICK_EMOJIS = ["👍", "🙏", "🔥", "💯", "😂", "🎉", "❤️", "👀", "✅", "🤝", "💎", "🙌"];
const MAX_MESSAGE_LENGTH = 4000;

function ChannelIcon({ channel, className }: { channel: Channel; className?: string }) {
  return channel.is_private ? (
    <Lock className={className} aria-label="Private channel" />
  ) : (
    <Hash className={className} aria-hidden="true" />
  );
}

function ChannelOptionsMenu({
  channel,
  onDeleted,
  onLeft,
}: {
  channel: Channel;
  onDeleted: () => void;
  onLeft: () => void;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const perms = useChannelPermissions(channel);
  const [editOpen, setEditOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);

  const pinMutation = useMutation({
    mutationFn: async (pinned: boolean) => {
      const { data, error } = await supabase.from("channels").update({ is_pinned: pinned }).eq("id", channel.id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("not-permitted");
    },
    onSuccess: (_d, pinned) => {
      queryClient.invalidateQueries({ queryKey: channelKeys.all });
      toast.success(pinned ? "Channel pinned" : "Channel unpinned");
    },
    onError: () => toast.error("Couldn't change the pin."),
  });

  const leaveMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not signed in");
      const { error } = await supabase.from("channel_members").delete().eq("channel_id", channel.id).eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: channelKeys.all });
      queryClient.invalidateQueries({ queryKey: ["my-channel-memberships"] });
      toast.success(`You left #${channel.name}`);
      onLeft();
    },
    onError: () => toast.error("Couldn't leave the channel."),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from("channels").delete().eq("id", channel.id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("not-permitted");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: channelKeys.all });
      toast.success("Channel deleted");
      onDeleted();
    },
    onError: () => toast.error("Couldn't delete the channel."),
  });

  return (
    <>
      <Button variant="ghost" size="icon" aria-label="Channel members" onClick={() => setMembersOpen(true)}>
        <Users className="w-5 h-5" />
      </Button>
      {(perms.canManage || perms.canLeave || perms.canDelete) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Channel options">
              <MoreVertical className="w-5 h-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {perms.canManage && (
              <>
                <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                  <Edit className="w-4 h-4 mr-2" aria-hidden="true" />
                  Edit channel
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => pinMutation.mutate(!channel.is_pinned)}>
                  {channel.is_pinned ? (
                    <PinOff className="w-4 h-4 mr-2" aria-hidden="true" />
                  ) : (
                    <Pin className="w-4 h-4 mr-2" aria-hidden="true" />
                  )}
                  {channel.is_pinned ? "Unpin channel" : "Pin channel"}
                </DropdownMenuItem>
              </>
            )}
            {perms.canLeave && (
              <DropdownMenuItem
                onSelect={() => {
                  const warning = channel.is_private
                    ? `Leave #${channel.name}? You'll need to be added again to rejoin.`
                    : `Leave #${channel.name}?`;
                  if (window.confirm(warning)) leaveMutation.mutate();
                }}
              >
                <LogOut className="w-4 h-4 mr-2" aria-hidden="true" />
                Leave channel
              </DropdownMenuItem>
            )}
            {perms.canDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive"
                  onSelect={() => {
                    if (window.confirm(`Delete #${channel.name} and all of its messages? This cannot be undone.`)) {
                      deleteMutation.mutate();
                    }
                  }}
                >
                  <Trash2 className="w-4 h-4 mr-2" aria-hidden="true" />
                  Delete channel
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <EditChannelDialog channel={channel} open={editOpen} onOpenChange={setEditOpen} />
      <ChannelMembersDialog channel={channel} open={membersOpen} onOpenChange={setMembersOpen} />
    </>
  );
}

const Chat = () => {
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [channelSearchQuery, setChannelSearchQuery] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: channels = [], isLoading: channelsLoading, isError: channelsError, refetch: refetchChannels } = useChannels();
  const { byUserId } = useMemberLookup();
  const selectedChannel = channels.find((c) => c.id === selectedChannelId);
  const perms = useChannelPermissions(selectedChannel);

  const {
    data: messages = [],
    isLoading: messagesLoading,
    isError: messagesError,
  } = useChannelMessages(selectedChannel && perms.canRead ? selectedChannel.id : null);

  const filteredChannels = useMemo(() => {
    const q = channelSearchQuery.trim().toLowerCase();
    if (!q) return channels;
    return channels.filter((c) => c.name.toLowerCase().includes(q) || c.description?.toLowerCase().includes(q));
  }, [channels, channelSearchQuery]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        (byUserId.get(m.user_id)?.full_name ?? "").toLowerCase().includes(q) ||
        (m.attachment_name ?? "").toLowerCase().includes(q),
    );
  }, [messages, searchQuery, byUserId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedChannelId]);

  useEffect(() => {
    if (selectedChannelId && !channelsLoading && !selectedChannel) setSelectedChannelId(null);
  }, [selectedChannelId, selectedChannel, channelsLoading]);

  const sendMessageMutation = useMutation({
    mutationFn: async ({ content, file }: { content: string; file: File | null }) => {
      if (!selectedChannelId || !user) throw new Error("Missing channel or user");
      let attachment: { attachment_path: string; attachment_name: string; attachment_type: string; attachment_size: number } | null =
        null;
      if (file) {
        const path = attachmentPath(selectedChannelId, user.id, file.name);
        const { error: uploadError } = await supabase.storage
          .from(CHAT_ATTACHMENT_BUCKET)
          .upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) throw new Error("upload-failed");
        attachment = { attachment_path: path, attachment_name: file.name.slice(0, 255), attachment_type: file.type, attachment_size: file.size };
      }
      const { error } = await supabase.from("messages").insert({
        channel_id: selectedChannelId,
        user_id: user.id,
        content,
        ...attachment,
      });
      if (error) {
        if (attachment) await supabase.storage.from(CHAT_ATTACHMENT_BUCKET).remove([attachment.attachment_path]);
        throw error;
      }
    },
    onSuccess: () => {
      setMessage("");
      setPendingFile(null);
      queryClient.invalidateQueries({ queryKey: channelKeys.messages(selectedChannelId) });
    },
    onError: (error: Error) => {
      toast.error(
        error.message === "upload-failed"
          ? "The file couldn't be uploaded. Please try again."
          : "Failed to send message. Please try again.",
      );
    },
  });

  const deleteMessageMutation = useMutation({
    mutationFn: async ({ id, attachment }: { id: string; attachment: string | null }) => {
      const { data, error } = await supabase.from("messages").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("not-permitted");
      if (attachment) await supabase.storage.from(CHAT_ATTACHMENT_BUCKET).remove([attachment]);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: channelKeys.messages(selectedChannelId) }),
    onError: () => toast.error("Couldn't delete that message."),
  });

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const problem = validateAttachment(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setPendingFile(file);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const content = message.trim();
    if ((!content && !pendingFile) || !selectedChannelId || sendMessageMutation.isPending) return;
    if (content.length > MAX_MESSAGE_LENGTH) {
      toast.error(`Messages can be at most ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }
    sendMessageMutation.mutate({ content, file: pendingFile });
  };

  const canPost = !!selectedChannel && perms.canRead;

  return (
    <AppLayout>
      <div className="h-[calc(100dvh-8rem)] flex gap-4 lg:gap-6">
        <aside
          className={cn(
            "w-full md:w-64 glass-card rounded-xl flex-col overflow-hidden",
            selectedChannel ? "hidden md:flex" : "flex",
          )}
          aria-label="Channels"
        >
          <div className="p-4 border-b border-border">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
              <Input
                placeholder="Search channels..."
                aria-label="Search channels"
                className="pl-10 bg-secondary/50"
                value={channelSearchQuery}
                onChange={(e) => setChannelSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <ScrollArea className="flex-1 p-3">
            <div className="flex items-center justify-between px-2 mb-2">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Channels</h2>
              <CreateChannelDialog onChannelCreated={setSelectedChannelId}>
                <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Create channel">
                  <span className="text-lg" aria-hidden="true">
                    +
                  </span>
                </Button>
              </CreateChannelDialog>
            </div>
            {channelsLoading ? (
              <div className="space-y-2" role="status" aria-label="Loading channels">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 bg-secondary/30 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : channelsError ? (
              <div className="px-3 py-2 space-y-2" role="alert">
                <p className="text-sm text-destructive">Couldn't load channels.</p>
                <Button size="sm" variant="outline" onClick={() => refetchChannels()}>
                  Try again
                </Button>
              </div>
            ) : filteredChannels.length === 0 ? (
              <p className="text-sm text-muted-foreground px-3 py-2">
                {channelSearchQuery ? "No channels match your search" : "No channels yet. Create one to get started!"}
              </p>
            ) : (
              <ul className="space-y-1">
                {filteredChannels.map((channel) => (
                  <li key={channel.id}>
                    <button
                      onClick={() => {
                        setSelectedChannelId(channel.id);
                        setSearchQuery("");
                        setPendingFile(null);
                      }}
                      aria-current={selectedChannelId === channel.id ? "true" : undefined}
                      className={cn(
                        "w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-left",
                        selectedChannelId === channel.id
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-secondary text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <ChannelIcon channel={channel} className="w-4 h-4 shrink-0" />
                      <span className="flex-1 truncate">{channel.name}</span>
                      {channel.is_pinned && <Pin className="w-3 h-3" aria-label="Pinned" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </ScrollArea>
        </aside>

        <section
          className={cn("flex-1 glass-card rounded-xl flex-col overflow-hidden min-w-0", selectedChannel ? "flex" : "hidden md:flex")}
          aria-label="Conversation"
        >
          {selectedChannel ? (
            <>
              <header className="min-h-16 px-3 sm:px-6 py-2 flex items-center justify-between gap-2 border-b border-border">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden shrink-0"
                    aria-label="Back to channels"
                    onClick={() => setSelectedChannelId(null)}
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </Button>
                  <ChannelIcon channel={selectedChannel} className="w-5 h-5 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-foreground truncate">{selectedChannel.name}</h2>
                    {selectedChannel.description && (
                      <p className="text-xs text-muted-foreground truncate">{selectedChannel.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <ChannelOptionsMenu
                    channel={selectedChannel}
                    onDeleted={() => setSelectedChannelId(null)}
                    onLeft={() => setSelectedChannelId(null)}
                  />
                </div>
              </header>

              {perms.canRead && messages.length > 0 && (
                <div className="px-3 sm:px-6 py-2 border-b border-border bg-secondary/30">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                    <Input
                      placeholder="Search messages..."
                      aria-label="Search messages"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10 pr-10 bg-background"
                    />
                    {searchQuery && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                        aria-label="Clear search"
                        onClick={() => setSearchQuery("")}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  {searchQuery && (
                    <p className="text-xs text-muted-foreground mt-1" aria-live="polite">
                      {filteredMessages.length} of {messages.length} messages
                    </p>
                  )}
                </div>
              )}

              <ScrollArea className="flex-1 p-3 sm:p-6">
                {!perms.canRead ? (
                  <div className="flex items-center justify-center h-full text-center">
                    <p className="text-muted-foreground">You're not a member of this private channel.</p>
                  </div>
                ) : messagesLoading ? (
                  <div className="space-y-4" role="status" aria-label="Loading messages">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-full bg-secondary/30 animate-pulse" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 w-24 bg-secondary/30 rounded animate-pulse" />
                          <div className="h-4 w-full bg-secondary/30 rounded animate-pulse" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : messagesError ? (
                  <div className="flex items-center justify-center h-full" role="alert">
                    <p className="text-muted-foreground">Couldn't load messages. Please try again.</p>
                  </div>
                ) : filteredMessages.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-center">
                    <div>
                      <Hash className="w-12 h-12 text-muted-foreground mx-auto mb-2 opacity-50" aria-hidden="true" />
                      <p className="text-muted-foreground">
                        {searchQuery ? "No messages match your search" : "No messages yet. Start the conversation!"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <ol className="space-y-6" aria-live="polite">
                    {filteredMessages.map((msg) => {
                      const author = byUserId.get(msg.user_id);
                      const name = author?.full_name || (msg.user_id === user?.id ? "You" : "Member");
                      const canDeleteMessage = msg.user_id === user?.id || perms.canManage;
                      return (
                        <li key={msg.id} className="flex items-start gap-3 group">
                          <Avatar className="w-10 h-10 border border-border shrink-0">
                            <AvatarImage src={resolveAvatarUrl(author?.avatar_url) || undefined} alt="" />
                            <AvatarFallback className="bg-primary text-primary-foreground">{name[0] || "U"}</AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-foreground">{name}</span>
                              <time className="text-xs text-muted-foreground" dateTime={msg.created_at}>
                                {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true })}
                              </time>
                              {canDeleteMessage && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                                  aria-label="Delete message"
                                  onClick={() => {
                                    if (window.confirm("Delete this message?")) {
                                      deleteMessageMutation.mutate({ id: msg.id, attachment: msg.attachment_path });
                                    }
                                  }}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>
                            {msg.content && <p className="text-foreground/90 mt-1 whitespace-pre-wrap break-words">{msg.content}</p>}
                            {msg.attachment_path && (
                              <button
                                type="button"
                                className="mt-2 inline-flex items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-sm hover:bg-secondary max-w-full"
                                onClick={() =>
                                  openAttachment(msg.attachment_path as string).catch(() => toast.error("Couldn't open the file."))
                                }
                              >
                                <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span className="truncate">{msg.attachment_name || "Attachment"}</span>
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
                <div ref={messagesEndRef} />
              </ScrollArea>

              {canPost && (
                <div className="p-3 sm:p-4 border-t border-border space-y-2">
                  {pendingFile && (
                    <div className="flex items-center gap-2 text-sm rounded-lg bg-secondary/50 px-3 py-2">
                      <Paperclip className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate flex-1">{pendingFile.name}</span>
                      <Button variant="ghost" size="icon" className="h-6 w-6" aria-label="Remove attachment" onClick={() => setPendingFile(null)}>
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                  <form onSubmit={handleSendMessage} className="flex items-center gap-1 sm:gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={CHAT_ATTACHMENT_ACCEPT}
                      className="hidden"
                      onChange={handleFilePicked}
                      aria-hidden="true"
                      tabIndex={-1}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Attach a file"
                      disabled={sendMessageMutation.isPending}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Paperclip className="w-5 h-5" />
                    </Button>
                    <Input
                      placeholder={`Message #${selectedChannel.name}`}
                      aria-label={`Message #${selectedChannel.name}`}
                      value={message}
                      maxLength={MAX_MESSAGE_LENGTH}
                      onChange={(e) => setMessage(e.target.value)}
                      className="flex-1 bg-secondary/50"
                      disabled={sendMessageMutation.isPending}
                    />
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button type="button" variant="ghost" size="icon" aria-label="Insert emoji">
                          <Smile className="w-5 h-5" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-56 p-2" align="end">
                        <div className="grid grid-cols-6 gap-1">
                          {QUICK_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              className="h-8 w-8 rounded hover:bg-secondary text-lg"
                              aria-label={`Insert ${emoji}`}
                              onClick={() => setMessage((m) => (m + emoji).slice(0, MAX_MESSAGE_LENGTH))}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                    <Button
                      type="submit"
                      variant="hero"
                      size="icon"
                      aria-label="Send message"
                      disabled={(!message.trim() && !pendingFile) || sendMessageMutation.isPending}
                    >
                      <Send className="w-5 h-5" />
                    </Button>
                  </form>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center justify-center h-full p-6 text-center">
              <div>
                <Hash className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" aria-hidden="true" />
                <h2 className="text-xl font-display font-bold text-foreground mb-2">No Channel Selected</h2>
                <p className="text-muted-foreground">
                  {channels.length === 0 ? "Create a channel to get started!" : "Select a channel from the sidebar"}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
};

export default Chat;
