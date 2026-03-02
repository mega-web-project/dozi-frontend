import { useState, useEffect } from "react";
import { ArrowLeft, Search, UserPlus, MessageCircle, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { fetchAllUsers, createPrivateChat } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import { ChatAvatar } from "@/components/chat/Avatar";
import { cn } from "@/lib/utils";

interface Contact {
  id: string;
  name: string;
  avatar?: string;
  status?: string;
  online?: boolean;
  lastSeen?: string;
}

const ContactsPage = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const currentUserId = useAuthStore((s) => s.user?.id?.toString());

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const usersData = await fetchAllUsers();
        const list = Array.isArray(usersData) ? usersData : usersData?.users ?? usersData?.data ?? [];
        const mapped: Contact[] = list.map((user: any) => ({
          id: user.id?.toString(),
          name: user.name || "Unknown",
          avatar: user.avatar || undefined,
          status: user.status || undefined,
          online: Boolean(user.online),
          lastSeen: user.last_seen || user.lastSeen || undefined,
        }));
        setContacts(mapped);
      } catch (err: any) {
        setError(err.message || "Failed to load contacts");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  const filteredUsers = contacts.filter((user) => {
    if (user.id === currentUserId) return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return user.name?.toLowerCase().includes(q) || user.status?.toLowerCase().includes(q);
  });

  const onlineUsers = [...filteredUsers]
    .filter((u) => u.online)
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  const offlineUsers = [...filteredUsers]
    .filter((u) => !u.online)
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));

  const goToChat = async (userId: string) => {
    try {
      const conversation = await createPrivateChat(userId);
      navigate(`/?chat=${conversation.id}`);
    } catch {
      navigate("/");
    }
  };

  return (
    <div className="flex h-screen bg-background">
      <div className="w-full max-w-2xl mx-auto flex flex-col">
        <div className="bg-primary text-primary-foreground border-b border-white/10">
          <div className="px-4 pt-3 pb-3 flex items-center gap-3">
            <button
              onClick={() => navigate("/")}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex-1 min-w-0">
              <h1 className="text-lg font-display font-bold">Contacts</h1>
              <p className="text-xs text-primary-foreground/70">
                {onlineUsers.length} online, {offlineUsers.length} offline
              </p>
            </div>
            <button
              onClick={() => navigate("/?createGroup=1")}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors"
              title="Create group"
            >
              <UserPlus className="h-5 w-5" />
            </button>
          </div>

          <div className="px-4 pb-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-primary-foreground/50" />
              <input
                type="text"
                placeholder="Search contacts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white/10 rounded-full text-sm text-primary-foreground placeholder:text-primary-foreground/40 outline-none focus:bg-white/15 transition-colors"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin bg-card">
          {loading && (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center justify-center py-20 text-destructive animate-fade-in">
              <p className="text-sm font-medium">{error}</p>
              <button
                onClick={() => window.location.reload()}
                className="mt-2 text-xs text-primary hover:underline"
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && (
            <>
              <div className="p-4 border-b border-border">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-border bg-background px-3 py-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Online</p>
                    <p className="text-lg font-bold text-foreground">{onlineUsers.length}</p>
                  </div>
                  <div className="rounded-xl border border-border bg-background px-3 py-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Offline</p>
                    <p className="text-lg font-bold text-foreground">{offlineUsers.length}</p>
                  </div>
                </div>
              </div>

              {onlineUsers.length > 0 && (
                <div>
                  <div className="sticky top-0 z-10 px-4 py-2.5 text-xs font-semibold text-primary uppercase tracking-wider bg-muted/90 backdrop-blur border-y border-border">
                    Online ({onlineUsers.length})
                  </div>
                  {onlineUsers.map((user, i) => (
                    <div
                      key={user.id}
                      className="animate-fade-in"
                      style={{ animationDelay: `${i * 20}ms`, animationFillMode: "backwards" }}
                    >
                      <ContactItem user={user} onMessage={() => goToChat(user.id)} />
                    </div>
                  ))}
                </div>
              )}

              {offlineUsers.length > 0 && (
                <div>
                  <div className="sticky top-0 z-10 px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider bg-muted/90 backdrop-blur border-y border-border">
                    Offline ({offlineUsers.length})
                  </div>
                  {offlineUsers.map((user, i) => (
                    <div
                      key={user.id}
                      className="animate-fade-in"
                      style={{ animationDelay: `${(onlineUsers.length + i) * 20}ms`, animationFillMode: "backwards" }}
                    >
                      <ContactItem user={user} onMessage={() => goToChat(user.id)} />
                    </div>
                  ))}
                </div>
              )}

              {filteredUsers.length === 0 && (
                <div className="flex flex-col items-center justify-center py-20 text-muted-foreground animate-fade-in">
                  <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
                    <Search className="h-7 w-7 opacity-40" />
                  </div>
                  <p className="text-sm font-medium">No contacts found</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">Try a different search term</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

function ContactItem({ user, onMessage }: { user: Contact; onMessage: () => void }) {
  const subtitle = user.online
    ? user.status || "Active now"
    : user.lastSeen
    ? `Last seen ${user.lastSeen}`
    : user.status || "Offline";

  return (
    <button
      onClick={onMessage}
      className="w-full flex items-center gap-3.5 px-4 py-3.5 hover:bg-muted/40 transition-colors text-left group border-b border-border/40"
    >
      <ChatAvatar
        name={user.name || "Unknown"}
        online={user.online}
        avatarUrl={user.avatar}
        showPresence
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-foreground truncate">{user.name || "Unknown"}</p>
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
              user.online ? "bg-online/15 text-online" : "bg-muted text-muted-foreground"
            )}
          >
            {user.online ? "Online" : "Offline"}
          </span>
        </div>
        <p className={cn("text-xs truncate mt-0.5", user.online ? "text-muted-foreground" : "text-muted-foreground/60")}>
          {subtitle}
        </p>
      </div>
      <div className="p-2 rounded-full opacity-0 group-hover:opacity-100 text-primary hover:bg-primary/10 transition-all">
        <MessageCircle className="h-4.5 w-4.5" />
      </div>
    </button>
  );
}

export default ContactsPage;
