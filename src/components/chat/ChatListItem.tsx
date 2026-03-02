import { cn } from "@/lib/utils";
import { Chat } from "@/types/chat";
import { ChatAvatar } from "./Avatar";
import { Check, CheckCheck, Users } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";

interface ChatListItemProps {
  chat: Chat;
  isActive: boolean;
  onClick: () => void;
}

export function ChatListItem({ chat, isActive, onClick }: ChatListItemProps) {
  const currentUserId = String(useAuthStore((s) => s.user?.id));
  const participants = chat.participantDetails || [];




  // Find the other user in private chat
  const otherUser =
    chat.type === "private"
      ? participants.find((u) => String(u.id) !== currentUserId)
      : null;

    

  const name =
    chat.type === "group"
      ? (chat.groupName || chat.name || chat.title || "Group")
      : otherUser?.name || chat.name || "Unknown";


  const otherUserId = chat.type === "private" ? otherUser?.id : undefined;

  const StatusIcon = chat.lastMessage?.status === "read" ? CheckCheck : Check;
  const isMine =
    chat.lastMessage?.senderId === currentUserId || chat.lastMessage?.senderId === "me";

  if (chat.type === "private" && !otherUser) return null; // Safety

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-4 py-3 transition-colors text-left border-b border-border/50",
        "hover:bg-muted/50",
        isActive && "bg-primary/5"
      )}
    >
      <div className="relative">
        {chat.type === "group" ? (
          chat.avatar ? (
            <ChatAvatar name={name} size="md" avatarUrl={chat.avatar} />
          ) : (
            <div className="h-11 w-11 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Users className="h-5 w-5 text-primary" />
            </div>
          )
        ) : (
          <ChatAvatar name={name} userId={otherUserId} online={otherUser?.online} showPresence avatarUrl={otherUser?.avatar}/>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-sm text-foreground truncate">{name}</span>
          <span
            className={cn(
              "text-[11px] flex-shrink-0 ml-2",
              chat.unreadCount > 0 ? "text-primary font-medium" : "text-muted-foreground"
            )}
          >
            {chat.lastMessage?.timestamp}
          </span>
        </div>

        <div className="flex items-center justify-between mt-0.5">
          <div className="flex items-center gap-1 min-w-0 flex-1">
            {isMine && (
              <StatusIcon
                className={cn(
                  "h-3.5 w-3.5 flex-shrink-0",
                  chat.lastMessage?.status === "read" ? "text-accent" : "text-muted-foreground"
                )}
              />
            )}
            {chat.isTyping ? (
              <span className="text-xs text-primary font-medium truncate">typing...</span>
            ) : (
              <span className="text-xs text-muted-foreground truncate">
                {chat.type === "group" && !isMine && chat.lastMessage
                  ? `${participants.find((u) => u.id === chat.lastMessage!.senderId)?.name?.split(" ")[0] || "?"}: `
                  : ""}
                {chat.lastMessage?.text}
              </span>
            )}
          </div>
          {chat.unreadCount > 0 && (
            <span className="ml-2 flex-shrink-0 bg-primary text-primary-foreground text-[11px] font-bold rounded-full h-5 min-w-5 flex items-center justify-center px-1.5">
              {chat.unreadCount}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
