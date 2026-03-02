import { useEffect, useState } from "react";
import { Search, MessageSquarePlus, Settings, Users, Moon, Sun, Phone, Megaphone, Lightbulb } from "lucide-react";
import { useTheme } from "@/hooks/use-theme";
import { useLocation, useNavigate } from "react-router-dom";
import { Chat, CallRecord } from "@/types/chat";
import { ChatListItem } from "./ChatListItem";
import { CreateGroupDialog } from "./CreateGroupDialog";
import { CallHistoryList } from "./CallHistoryList";
import { useAuthStore } from "@/stores/authStore";
import { getPusher } from "@/lib/pusher";

interface ChatListProps {
  chats: Chat[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onGroupCreated?: (chat: Chat) => void;
  openCreateGroupNonce?: number;
  callHistory?: CallRecord[];
  contactNames?: Record<string, string>;
}

export function ChatList({
  chats,
  activeChatId,
  onSelectChat,
  onGroupCreated,
  openCreateGroupNonce = 0,
  callHistory = [],
  contactNames = {}
}: ChatListProps) {
  const NEWS_BADGE_KEY = "news_quick_badge_count";
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);


  const currentUserId = String(user?.id);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showCallHistory, setShowCallHistory] = useState(false);
  const [newsBadgeCount, setNewsBadgeCount] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    const saved = localStorage.getItem(NEWS_BADGE_KEY);
    const parsed = saved ? Number(saved) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  });
  const { theme, toggleTheme } = useTheme();
  const iconButtonClass =
    "h-9 w-9 rounded-full flex items-center justify-center transition-colors";
  const quickActionClass =
    "group flex flex-col items-center gap-1.5 px-2 py-1.5 rounded-xl transition-colors hover:bg-white/10";

  useEffect(() => {
    if (openCreateGroupNonce > 0) {
      setShowCreateGroup(true);
      setShowCallHistory(false);
    }
  }, [openCreateGroupNonce]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem(NEWS_BADGE_KEY, String(newsBadgeCount));
  }, [newsBadgeCount]);

  useEffect(() => {
    if (location.pathname.startsWith("/news")) {
      setNewsBadgeCount(0);
    }
  }, [location.pathname]);

  useEffect(() => {
    let channel: any;
    let pusher: any;

    try {
      pusher = getPusher();
      channel = pusher.subscribe("news");
    } catch {
      return;
    }

    const onNewPost = () => {
      if (location.pathname.startsWith("/news")) return;
      setNewsBadgeCount((prev) => prev + 1);
    };

    ["news.posted", "news.created", "NewsCreated", "App\\Events\\NewsCreated"].forEach(
      (eventName) => {
        channel.bind(eventName, onNewPost);
      }
    );

    return () => {
      if (!channel) return;
      channel.unbind("news.posted", onNewPost);
      channel.unbind("news.created", onNewPost);
      channel.unbind("NewsCreated", onNewPost);
      channel.unbind("App\\Events\\NewsCreated", onNewPost);
      if (pusher) {
        pusher.unsubscribe("news");
      }
    };
  }, [location.pathname]);

  // Filter chats to hide self-chats and match search query
  const filteredChats = chats.filter((chat) => {
    if (chat.type === "private") {
      const participants = chat.participantDetails || [];
      const otherParticipants = participants.filter(
        (u) => String(u.id) !== currentUserId
      );
      if (otherParticipants.length === 0) return false;
    }

    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const displayName =
      chat.type === "group"
        ? (chat.groupName || chat.name || chat.title || "")
        : (chat.name || "");
    if (displayName.toLowerCase().includes(q)) return true;
    if (chat.lastMessage?.text?.toLowerCase().includes(q)) return true;
    return false;
  });


  // Show call history screen
  if (showCallHistory) {
    return (
      <CallHistoryList
        calls={callHistory}
        onClose={() => setShowCallHistory(false)}
        contactNames={contactNames}
        onCallBack={(contactId, type) => {
          const chat = chats.find(
            (c) => c.type === "private" && c.participants.includes(contactId)
          );
          if (chat) {
            onSelectChat(chat.id);
            setShowCallHistory(false);
          }
        }}
      />
    );
  }

  return (
    <div className="flex flex-col h-full bg-dozi-sidebar">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 bg-primary">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="h-8 w-8 rounded-full object-cover ring-2 ring-white/20"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-white/20 flex items-center justify-center text-primary-foreground font-bold text-sm">
                {user?.name?.charAt(0)?.toUpperCase() || "D"}
              </div>
            )}
            <div className="flex flex-col">
              <h1 className="text-sm font-display font-bold text-primary-foreground leading-tight">
                {user?.name || "Dozi Pro"}
              </h1>
              {user?.email && (
                <span className="text-[11px] text-primary-foreground/60 leading-tight truncate max-w-[120px]">
                  {user.email}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={toggleTheme}
              className={`${iconButtonClass} bg-white/10 hover:bg-white/20 text-primary-foreground/85`}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>

            <button
              onClick={() => navigate("/settings")}
              className={`${iconButtonClass} bg-white/10 hover:bg-white/20 text-primary-foreground/85`}
              title="Settings"
            >
              <Settings className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-primary-foreground/50" />
          <input
            type="text"
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white/10 rounded-full text-sm text-primary-foreground placeholder:text-primary-foreground/40 outline-none focus:bg-white/15 transition-colors"
          />
        </div>

        {/* Quick access tools (WhatsApp-style dock) */}
        <div className="mt-2 rounded-2xl bg-white/10 backdrop-blur-sm px-2 py-1.5">
          <div className="flex items-start justify-between">
            <button
              onClick={() => setShowCreateGroup(true)}
              className={`${quickActionClass} text-primary-foreground min-w-[56px]`}
              title="New group"
            >
              <span className="h-9 w-9 rounded-full bg-primary-foreground text-primary flex items-center justify-center shadow-sm">
                <MessageSquarePlus className="h-4.5 w-4.5" />
              </span>
              <span className="text-[10px] font-medium text-primary-foreground/90">Group</span>
            </button>

            <button
              onClick={() => setShowCallHistory(true)}
              className={`${quickActionClass} text-primary-foreground/90 min-w-[56px]`}
              title="Call history"
            >
              <span className="h-9 w-9 rounded-full bg-white/15 group-hover:bg-white/25 flex items-center justify-center">
                <Phone className="h-4.5 w-4.5" />
              </span>
              <span className="text-[10px] font-medium">Calls</span>
            </button>

            <button
              onClick={() => navigate("/contacts")}
              className={`${quickActionClass} text-primary-foreground/90 min-w-[56px]`}
              title="Contacts"
            >
              <span className="h-9 w-9 rounded-full bg-white/15 group-hover:bg-white/25 flex items-center justify-center">
                <Users className="h-4.5 w-4.5" />
              </span>
              <span className="text-[10px] font-medium">Contacts</span>
            </button>

            <button
              onClick={() => {
                setNewsBadgeCount(0);
                navigate("/news");
              }}
              className={`${quickActionClass} text-primary-foreground/90 min-w-[56px]`}
              title="News"
            >
              <span className="relative h-9 w-9 rounded-full bg-white/15 group-hover:bg-white/25 flex items-center justify-center">
                <Megaphone className="h-4.5 w-4.5" />
                {newsBadgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-[10px] font-semibold text-white leading-4 text-center">
                    {newsBadgeCount > 99 ? "99+" : newsBadgeCount}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-medium">News</span>
            </button>

            <button
              onClick={() => navigate("/suggestions")}
              className={`${quickActionClass} text-primary-foreground/90 min-w-[56px]`}
              title="Suggestion Portal"
            >
              <span className="h-9 w-9 rounded-full bg-white/15 group-hover:bg-white/25 flex items-center justify-center">
                <Lightbulb className="h-4.5 w-4.5" />
              </span>
              <span className="text-[10px] font-medium">Suggest</span>
            </button>
          </div>
        </div>
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto scrollbar-thin bg-card">
        {filteredChats.map((chat, i) => (
          <div
            key={chat.id}
            className="animate-fade-in"
            style={{ animationDelay: `${i * 20}ms`, animationFillMode: "backwards" }}
          >
            <ChatListItem
              chat={chat}
              isActive={activeChatId === chat.id}
              onClick={() => onSelectChat(chat.id)}
            />
          </div>
        ))}
      </div>

      {/* Create Group Dialog */}
      {showCreateGroup && (
        <CreateGroupDialog
          onClose={() => setShowCreateGroup(false)}
          onCreated={(chat) => {
            setShowCreateGroup(false);
            onGroupCreated?.(chat);
          }}
        />
      )}
    </div>
  );
}
