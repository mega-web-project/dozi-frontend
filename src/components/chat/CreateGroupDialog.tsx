import { useState, useEffect } from "react";
import { X, Check, Loader2 } from "lucide-react";
import { Chat } from "@/types/chat";
import { fetchAllUsers, createConversation } from "@/lib/api";
import { ChatAvatar } from "./Avatar";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useAuthStore } from "@/stores/authStore";

interface UserItem {
  id: string;
  name: string;
  avatar?: string;
  status?: string;
  online?: boolean;
}

interface CreateGroupDialogProps {
  onClose: () => void;
  onCreated: (chat: Chat) => void;
}

export function CreateGroupDialog({ onClose, onCreated }: CreateGroupDialogProps) {
  const currentUserId = useAuthStore((s) => s.user?.id?.toString());
  const [step, setStep] = useState<"select" | "name">("select");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [groupName, setGroupName] = useState("");
  const [groupDescription, setGroupDescription] = useState("");
  const [groupLogo, setGroupLogo] = useState<File | null>(null);
  const [groupBanner, setGroupBanner] = useState<File | null>(null);
  const [whoCanSendMessages, setWhoCanSendMessages] = useState<"all" | "admins">("all");
  const [whoCanEditInfo, setWhoCanEditInfo] = useState<"all" | "admins">("admins");
  const [allowMemberInvite, setAllowMemberInvite] = useState(false);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetchAllUsers()
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.users ?? data?.data ?? [];
        const mapped = list
          .map((u: any) => ({ id: u.id?.toString(), name: u.name || "Unknown", avatar: u.avatar, status: u.status, online: u.online }))
          .filter((u: UserItem) => u.id && u.id !== currentUserId);
        setUsers(mapped);
      })
      .catch(() => setUsers([]))
      .finally(() => setLoadingUsers(false));
  }, [currentUserId]);

  const toggleUser = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreate = async () => {
    if (!groupName.trim() || selectedIds.length < 1 || creating) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const participantIds = Array.from(
        new Set(selectedIds.filter((id) => id !== currentUserId))
      );

      const conv = await createConversation({
        title: groupName.trim(),
        group_name: groupName.trim(),
        group_logo: groupLogo || undefined,
        group_banner: groupBanner || undefined,
        group_description: groupDescription.trim() || undefined,
        group_settings: {
          who_can_send_messages: whoCanSendMessages,
          who_can_edit_info: whoCanEditInfo,
          allow_member_invite: allowMemberInvite,
        },
        type: "group",
        is_group: true,
        participant_ids: participantIds.map((id) => Number(id) || id),
      });
      const raw = conv?.data ?? conv;
      const createdId = raw?.id?.toString();
      if (!createdId) {
        throw new Error("Group created but response did not include conversation id.");
      }
      const resolvedGroupName =
        raw?.group_name ||
        raw?.groupName ||
        raw?.title ||
        raw?.name ||
        groupName.trim();
      const chat: Chat = {
        id: createdId,
        type: "group",
        name: resolvedGroupName,
        title: raw?.title || resolvedGroupName,
        groupName: raw?.group_name || resolvedGroupName,
        groupDescription: raw?.group_description || groupDescription.trim() || undefined,
        groupBanner: raw?.group_banner || undefined,
        groupLogo: raw?.group_logo || undefined,
        participants: raw.participants?.map((p: any) => p.id?.toString()) || selectedIds,
        participantDetails: raw.participants?.map((p: any) => ({
          id: p.id?.toString(),
          name: p.name || "Unknown",
          avatar: p.avatar || undefined,
          online: p.online ?? false,
          lastSeen: p.last_seen || undefined,
          status: p.status || undefined,
        })) || [],
        unreadCount: 0,
        avatar: raw.group_logo || raw.avatar || undefined,
        isTyping: false,
      };
      toast({
        title: "Group created",
        description: `${resolvedGroupName} is ready.`,
      });
      onCreated(chat);
    } catch (err: any) {
      const validationErrors = err?.response?.data?.errors;
      const msg = validationErrors
        ? Object.values(validationErrors).flat().join(", ")
        : err?.response?.data?.message || err?.message || "Failed to create group";
      console.error("[CreateGroup] Failed:", err, "Validation:", validationErrors);
      setErrorMsg(msg);
      toast({
        title: "Could not create group",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-card w-full max-w-md rounded-2xl shadow-xl border border-border overflow-hidden animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="font-display font-bold text-foreground">
            {step === "select" ? "Select Members" : "Group Name"}
          </h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-muted transition-colors text-muted-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {step === "select" ? (
          <>
            {/* Selected chips */}
            {selectedIds.length > 0 && (
              <div className="px-4 pt-3 flex flex-wrap gap-1.5">
                {selectedIds.map((id) => {
                  const u = users.find((x) => x.id === id);
                  return (
                    <span
                      key={id}
                      onClick={() => toggleUser(id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full cursor-pointer hover:bg-primary/20 transition-colors"
                    >
                      {u?.name}
                      <X className="h-3 w-3" />
                    </span>
                  );
                })}
              </div>
            )}

            {/* User list */}
            <div className="max-h-[300px] overflow-y-auto scrollbar-thin py-2">
              {loadingUsers ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : users.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-10">No users found</p>
              ) : (
                users.map((user) => {
                  const selected = selectedIds.includes(user.id);
                  return (
                    <button
                      key={user.id}
                      onClick={() => toggleUser(user.id)}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 transition-colors"
                    >
                      <ChatAvatar name={user.name} online={user.online} size="sm" />
                      <div className="flex-1 text-left min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{user.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{user.status}</p>
                      </div>
                      <div className={cn(
                        "h-5 w-5 rounded-full border-2 flex items-center justify-center transition-colors",
                        selected ? "bg-primary border-primary" : "border-muted-foreground/30"
                      )}>
                        {selected && <Check className="h-3 w-3 text-primary-foreground" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Next */}
            <div className="p-4 border-t border-border">
              <button
                onClick={() => setStep("name")}
                disabled={selectedIds.length < 1}
                className={cn(
                  "w-full py-2.5 rounded-xl font-medium text-sm transition-all",
                  selectedIds.length >= 1
                    ? "bg-primary text-primary-foreground hover:opacity-90"
                    : "bg-muted text-muted-foreground cursor-not-allowed"
                )}
              >
                Next ({selectedIds.length} selected)
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-4 space-y-3">
              <input
                type="text"
                placeholder="Enter group name..."
                value={groupName}
                onChange={(e) => { setGroupName(e.target.value); setErrorMsg(null); }}
                autoFocus
                className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-1 focus:ring-primary transition-all"
              />
              <textarea
                placeholder="Group description (optional)"
                value={groupDescription}
                onChange={(e) => setGroupDescription(e.target.value)}
                rows={3}
                className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-1 focus:ring-primary transition-all resize-none"
              />
              <label className="block text-xs text-muted-foreground">
                Group logo (optional, jpg/png/webp, up to 5MB)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/jpg,image/webp"
                  onChange={(e) => setGroupLogo(e.target.files?.[0] || null)}
                  className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm text-foreground outline-none focus:ring-1 focus:ring-primary"
                />
                {groupLogo && (
                  <span className="block mt-1 text-[11px] text-muted-foreground">
                    Selected: {groupLogo.name}
                  </span>
                )}
              </label>
              <label className="block text-xs text-muted-foreground">
                Group banner (optional, jpg/png/webp, up to 10MB)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/jpg,image/webp"
                  onChange={(e) => setGroupBanner(e.target.files?.[0] || null)}
                  className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm text-foreground outline-none focus:ring-1 focus:ring-primary"
                />
                {groupBanner && (
                  <span className="block mt-1 text-[11px] text-muted-foreground">
                    Selected: {groupBanner.name}
                  </span>
                )}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="text-xs text-muted-foreground">
                  Who can send messages
                  <select
                    value={whoCanSendMessages}
                    onChange={(e) => setWhoCanSendMessages(e.target.value as "all" | "admins")}
                    className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm text-foreground outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="all">All members</option>
                    <option value="admins">Admins only</option>
                  </select>
                </label>
                <label className="text-xs text-muted-foreground">
                  Who can edit info
                  <select
                    value={whoCanEditInfo}
                    onChange={(e) => setWhoCanEditInfo(e.target.value as "all" | "admins")}
                    className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm text-foreground outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="admins">Admins only</option>
                    <option value="all">All members</option>
                  </select>
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={allowMemberInvite}
                  onChange={(e) => setAllowMemberInvite(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Allow members to invite others
              </label>
              {errorMsg && (
                <p className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
                  {errorMsg}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                {selectedIds.length} members: {selectedIds.map((id) => users.find((u) => u.id === id)?.name).join(", ")}
              </p>
            </div>
            <div className="p-4 border-t border-border flex gap-2">
              <button
                onClick={() => setStep("select")}
                className="flex-1 py-2.5 rounded-xl font-medium text-sm bg-muted text-foreground hover:bg-muted/80 transition-all"
              >
                Back
              </button>
              <button
                onClick={handleCreate}
                disabled={!groupName.trim() || creating}
                className={cn(
                  "flex-1 py-2.5 rounded-xl font-medium text-sm transition-all",
                  groupName.trim() && !creating
                    ? "bg-primary text-primary-foreground hover:opacity-90"
                    : "bg-muted text-muted-foreground cursor-not-allowed"
                )}
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                ) : (
                  "Create Group"
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
