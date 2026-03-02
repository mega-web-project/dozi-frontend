import { useState, useEffect } from "react";
import { X, UserPlus, LogOut, Pencil, Loader2, Trash2, ShieldCheck, Shield } from "lucide-react";
import { ChatParticipant } from "@/types/chat";
import { ChatAvatar } from "./Avatar";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { fetchAllUsers, addParticipant, removeParticipant, updateParticipantRole, fetchConversation, createConversation } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import { AnimatePresence, motion } from "framer-motion";

interface GroupInfoPanelProps {
  conversationId: string;
  name: string;
  participants: ChatParticipant[];
  avatarUrl?: string;
  bannerUrl?: string;
  description?: string;
  onClose: () => void;
  onUpdated?: (updates: {
    name?: string;
    participants?: ChatParticipant[];
    description?: string;
    avatarUrl?: string;
    bannerUrl?: string;
  }) => void;
  onLeave?: () => void;
}

export function GroupInfoPanel({
  conversationId,
  name,
  participants,
  avatarUrl,
  bannerUrl,
  description,
  onClose,
  onUpdated,
  onLeave,
}: GroupInfoPanelProps) {
  const currentUserId = useAuthStore((s) => s.user?.id);
  const { toast } = useToast();
  const [members, setMembers] = useState<ChatParticipant[]>(participants);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [editing, setEditing] = useState(false);
  const [savedName, setSavedName] = useState(name);
  const [savedDescription, setSavedDescription] = useState(description || "");
  const [newName, setNewName] = useState(name);
  const [newDescription, setNewDescription] = useState(description || "");
  const [newLogoFile, setNewLogoFile] = useState<File | null>(null);
  const [newBannerFile, setNewBannerFile] = useState<File | null>(null);
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState(avatarUrl);
  const [currentBannerUrl, setCurrentBannerUrl] = useState(bannerUrl);
  const [whoCanSendMessages, setWhoCanSendMessages] = useState<"all" | "admins">("all");
  const [whoCanEditInfo, setWhoCanEditInfo] = useState<"all" | "admins">("admins");
  const [allowMemberInvite, setAllowMemberInvite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [allUsers, setAllUsers] = useState<{ id: string; name: string; avatar?: string }[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [togglingRoleId, setTogglingRoleId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [conversationCreatorId, setConversationCreatorId] = useState<string | null>(null);

  // Fetch conversation details to get full participant list
  useEffect(() => {
    setSavedName(name);
    setSavedDescription(description || "");
    setNewName(name);
    setNewDescription(description || "");
    setCurrentAvatarUrl(avatarUrl);
    setCurrentBannerUrl(bannerUrl);
  }, [name, description, avatarUrl, bannerUrl]);

  useEffect(() => {
    setLoadingMembers(true);
    fetchConversation(conversationId)
      .then((data) => {
        const raw = data?.conversation ?? data;
        const parts = raw?.participants || raw?.members || [];
        const groupSetting = raw?.group_setting ?? raw?.groupSetting;
        setConversationCreatorId(raw?.created_by?.toString?.() ?? null);
        const resolvedName = raw?.title || raw?.group_name || raw?.name || name;
        const resolvedDescription = raw?.group_description || description || "";
        setSavedName(resolvedName);
        setSavedDescription(resolvedDescription);
        setNewName(resolvedName);
        setNewDescription(resolvedDescription);
        setCurrentAvatarUrl(raw?.group_logo || raw?.avatar || avatarUrl);
        setCurrentBannerUrl(raw?.group_banner || bannerUrl);
        setWhoCanSendMessages(groupSetting?.who_can_send_messages === "admins" ? "admins" : "all");
        setWhoCanEditInfo(groupSetting?.who_can_edit_info === "all" ? "all" : "admins");
        setAllowMemberInvite(Boolean(groupSetting?.allow_member_invite));
        if (parts.length > 0) {
          const mapped: ChatParticipant[] = parts.map((p: any) => ({
            id: p.id?.toString(),
            name: p.name || "Unknown",
            avatar: p.avatar || undefined,
            online: p.online ?? false,
            lastSeen: p.last_seen || undefined,
            status: p.status || undefined,
            role: p.pivot?.role || p.role || undefined,
          }));
          setMembers(mapped);
        }
      })
      .catch((err) => {
        console.warn("[GroupInfo] Failed to fetch conversation details:", err);
      })
      .finally(() => setLoadingMembers(false));
  }, [conversationId, name, description, avatarUrl, bannerUrl]);

  const participantIds = new Set(members.map((p) => p.id));

  // Determine if current user is an admin
  const currentParticipant = members.find(
    (p) => p.id === currentUserId?.toString() || p.id === "me"
  );
  const isAdmin =
    currentParticipant?.role === "admin" ||
    (conversationCreatorId != null && conversationCreatorId === currentUserId?.toString());

  // Sort: admins first, then members
  const sortedParticipants = [...members].sort((a, b) => {
    if (a.role === "admin" && b.role !== "admin") return -1;
    if (a.role !== "admin" && b.role === "admin") return 1;
    return 0;
  });

  const handleSaveGroupInfo = async () => {
    if (!newName.trim() || saving) return;
    setSaving(true);
    try {
      const updated = await createConversation({
        conversation_id: conversationId,
        title: newName.trim(),
        group_name: newName.trim(),
        group_description: newDescription.trim() || undefined,
        group_logo: newLogoFile || undefined,
        group_banner: newBannerFile || undefined,
        group_settings: {
          who_can_send_messages: whoCanSendMessages,
          who_can_edit_info: whoCanEditInfo,
          allow_member_invite: allowMemberInvite,
        },
      });
      const raw = updated?.data ?? updated;
      const nextName = raw?.title || raw?.group_name || raw?.name || newName.trim();
      const nextDescription = raw?.group_description || newDescription.trim() || "";
      const nextAvatar = raw?.group_logo || raw?.avatar || currentAvatarUrl;
      const nextBanner = raw?.group_banner || currentBannerUrl;
      setSavedName(nextName);
      setSavedDescription(nextDescription);
      setNewName(nextName);
      setNewDescription(nextDescription);
      setCurrentAvatarUrl(nextAvatar);
      setCurrentBannerUrl(nextBanner);
      setNewLogoFile(null);
      setNewBannerFile(null);
      onUpdated?.({
        name: nextName,
        description: nextDescription || undefined,
        avatarUrl: nextAvatar,
        bannerUrl: nextBanner,
      });
      setEditing(false);
      toast({ title: "Group updated" });
    } catch (err: any) {
      toast({ title: "Error", description: err?.message || "Failed to update group", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async (userId: string) => {
    setAddingId(userId);
    try {
      const updated = await addParticipant(conversationId, userId);
      const raw = updated?.conversation ?? updated;
      const parts = raw?.participants || raw?.members || [];
      if (parts.length > 0) {
        const mapped: ChatParticipant[] = parts.map((p: any) => ({
          id: p.id?.toString(),
          name: p.name || "Unknown",
          avatar: p.avatar || undefined,
          online: p.online ?? false,
          lastSeen: p.last_seen || undefined,
          status: p.status || undefined,
          role: p.pivot?.role || p.role || undefined,
        }));
        onUpdated?.({ participants: mapped });
        setMembers(mapped);
      }
      const added = allUsers.find((u) => u.id === userId);
      toast({ title: `${added?.name || "User"} added` });
    } catch (err: any) {
      toast({ title: "Error", description: err?.message || "Failed to add member", variant: "destructive" });
    } finally {
      setAddingId(null);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    setRemovingId(userId);
    try {
      await removeParticipant(conversationId, userId);
      onUpdated?.({ participants: members.filter((p) => p.id !== userId) });
      setMembers((prev) => prev.filter((p) => p.id !== userId));
      toast({ title: "Member removed" });
    } catch (err: any) {
      toast({ title: "Error", description: err?.message || "Failed to remove", variant: "destructive" });
    } finally {
      setRemovingId(null);
    }
  };

  const handleToggleRole = async (userId: string, currentRole?: string) => {
    const newRole = currentRole === "admin" ? "member" : "admin";
    setTogglingRoleId(userId);
    try {
      await updateParticipantRole(conversationId, userId, newRole);
      onUpdated?.({
        participants: members.map((p) =>
          p.id === userId ? { ...p, role: newRole } : p
        ),
      });
      setMembers((prev) =>
        prev.map((p) => (p.id === userId ? { ...p, role: newRole } : p))
      );
      toast({ title: newRole === "admin" ? "Promoted to admin" : "Demoted to member" });
    } catch (err: any) {
      toast({ title: "Error", description: err?.message || "Failed to update role", variant: "destructive" });
    } finally {
      setTogglingRoleId(null);
    }
  };

  const handleLeave = async () => {
    if (!currentUserId || leaving) return;
    setLeaving(true);
    try {
      await removeParticipant(conversationId, currentUserId);
      toast({ title: "You left the group" });
      onLeave?.();
    } catch (err: any) {
      toast({ title: "Error", description: err?.message || "Failed to leave", variant: "destructive" });
    } finally {
      setLeaving(false);
    }
  };

  useEffect(() => {
    if (showAddMember && allUsers.length === 0) {
      setLoadingUsers(true);
      fetchAllUsers()
        .then((data) => {
          const list = Array.isArray(data) ? data : data?.users ?? data?.data ?? [];
          setAllUsers(
            list.map((u: any) => ({ id: u.id?.toString(), name: u.name || "Unknown", avatar: u.avatar }))
          );
        })
        .catch(() => setAllUsers([]))
        .finally(() => setLoadingUsers(false));
    }
  }, [showAddMember]);

  const availableUsers = allUsers.filter(
    (u) => !participantIds.has(u.id) && u.id !== currentUserId
  );

  return (
    <div className="absolute inset-0 z-30 bg-background/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="w-full max-w-2xl h-[min(92vh,860px)] bg-background border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="relative h-40 md:h-48">
          {currentBannerUrl ? (
            <img src={currentBannerUrl} alt={savedName} className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-primary/60 via-primary/40 to-primary/20" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/30 to-black/55" />
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/90">Group Info</p>
            <button onClick={onClose} className="p-1.5 rounded-lg bg-black/30 text-white hover:bg-black/45 transition-colors">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="absolute -bottom-9 left-6">
            {currentAvatarUrl ? (
              <img src={currentAvatarUrl} alt={savedName} className="h-[72px] w-[72px] rounded-2xl object-cover border-4 border-background shadow-md" />
            ) : (
              <div className="h-[72px] w-[72px] rounded-2xl bg-primary/20 border-4 border-background flex items-center justify-center shadow-md">
                <span className="text-2xl font-bold text-primary">{(savedName || "G").charAt(0).toUpperCase()}</span>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 pt-11 pb-4 border-b border-border">
          {editing ? (
            <div className="space-y-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoFocus
                className="w-full px-3 py-2 bg-muted rounded-xl text-sm text-foreground outline-none focus:ring-1 focus:ring-primary"
              />
              <textarea
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                rows={3}
                placeholder="Group description"
                className="w-full px-3 py-2 bg-muted rounded-xl text-sm text-foreground outline-none focus:ring-1 focus:ring-primary resize-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="block text-xs text-muted-foreground">
                  Group logo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/jpg,image/webp"
                    onChange={(e) => setNewLogoFile(e.target.files?.[0] || null)}
                    className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm text-foreground outline-none"
                  />
                </label>
                <label className="block text-xs text-muted-foreground">
                  Group banner
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/jpg,image/webp"
                    onChange={(e) => setNewBannerFile(e.target.files?.[0] || null)}
                    className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm text-foreground outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="text-xs text-muted-foreground">
                  Who can send messages
                  <select
                    value={whoCanSendMessages}
                    onChange={(e) => setWhoCanSendMessages(e.target.value as "all" | "admins")}
                    className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm text-foreground outline-none"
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
                    className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm text-foreground outline-none"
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
                Allow member invite
              </label>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSaveGroupInfo}
                  disabled={saving || !newName.trim()}
                  className="flex-1 p-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : "Save"}
                </button>
                <button
                  onClick={() => {
                    setEditing(false);
                    setNewName(savedName);
                    setNewDescription(savedDescription || "");
                    setNewLogoFile(null);
                    setNewBannerFile(null);
                  }}
                  className="flex-1 p-2 rounded-lg bg-muted text-muted-foreground hover:bg-muted/80"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg md:text-xl font-bold text-foreground leading-tight">{savedName}</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {loadingMembers ? "Loading..." : `${members.length} members`}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => {
                      setNewName(savedName);
                      setNewDescription(savedDescription || "");
                      setEditing(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary/10 text-primary hover:bg-primary/15 transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Group
                  </button>
                )}
              </div>
              {savedDescription && (
                <p className="text-sm text-muted-foreground mt-3 whitespace-pre-wrap">{savedDescription}</p>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin px-6 py-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Members</h4>
            {isAdmin && (
              <button
                onClick={() => setShowAddMember(!showAddMember)}
                className="flex items-center gap-1 text-xs text-primary font-medium hover:opacity-80 transition-opacity"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add
              </button>
            )}
          </div>

          {/* Add member dropdown */}
          <AnimatePresence>
            {showAddMember && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden mb-2"
              >
                <div className="bg-muted/50 rounded-xl p-2 max-h-[200px] overflow-y-auto scrollbar-thin">
                  {loadingUsers ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    </div>
                  ) : availableUsers.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">No users to add</p>
                  ) : (
                    availableUsers.map((user) => (
                      <button
                        key={user.id}
                        onClick={() => handleAddMember(user.id)}
                        disabled={addingId === user.id}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-muted transition-colors"
                      >
                        <ChatAvatar name={user.name} size="xs" />
                        <span className="text-sm text-foreground flex-1 text-left truncate">{user.name}</span>
                        {addingId === user.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                        ) : (
                          <UserPlus className="h-3.5 w-3.5 text-primary" />
                        )}
                      </button>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Member list */}
          <div className="space-y-0.5">
            {sortedParticipants.map((p) => {
              const isMe = p.id === currentUserId || p.id === "me";
              const isMemberAdmin = p.role === "admin";
              return (
                <div
                  key={p.id}
                  className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-muted/50 transition-colors"
                >
                  <ChatAvatar name={p.name} userId={p.id} size="sm" showPresence />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-medium text-foreground truncate">
                        {p.name} {isMe && <span className="text-muted-foreground">(You)</span>}
                      </p>
                      {isMemberAdmin && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-primary/10 text-primary text-[10px] font-semibold rounded-full shrink-0">
                          <ShieldCheck className="h-2.5 w-2.5" />
                          Admin
                        </span>
                      )}
                    </div>
                    {p.status && (
                      <p className="text-xs text-muted-foreground truncate">{p.status}</p>
                    )}
                  </div>
                  {/* Admin actions on other members */}
                  {isAdmin && !isMe && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        onClick={() => handleToggleRole(p.id, p.role)}
                        disabled={togglingRoleId === p.id}
                        className={cn(
                          "p-1.5 rounded-lg transition-colors",
                          isMemberAdmin
                            ? "hover:bg-muted text-primary"
                            : "hover:bg-muted text-muted-foreground"
                        )}
                        title={isMemberAdmin ? "Demote to member" : "Promote to admin"}
                      >
                        {togglingRoleId === p.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Shield className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        onClick={() => handleRemoveMember(p.id)}
                        disabled={removingId === p.id}
                        className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        title="Remove member"
                      >
                        {removingId === p.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-4 border-t border-border">
          <button
            onClick={handleLeave}
            disabled={leaving}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium text-destructive bg-destructive/10 hover:bg-destructive/20 transition-colors disabled:opacity-50"
          >
            {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
            Leave Group
          </button>
        </div>
      </motion.div>
    </div>
  );
}
