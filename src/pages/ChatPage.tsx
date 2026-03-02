import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { ChatList } from "@/components/chat/ChatList";
import { ChatView } from "@/components/chat/ChatView";
import { EmptyChat } from "@/components/chat/EmptyChat";
import { IncomingCallNotification } from "@/components/chat/IncomingCallNotification";
import { Chat, CallRecord } from "@/types/chat";
import { useAuthStore } from "@/stores/authStore";
import { fetchConversations, endCall } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { useUserChannel } from "@/hooks/use-user-channel";
import { useChatListChannels } from "@/hooks/use-chat-list-channels";
import { useNotificationSound } from "@/hooks/use-notification-sound";
import { useDesktopNotification } from "@/hooks/use-desktop-notification";
import { useToast } from "@/hooks/use-toast";

const ChatPage = () => {
  const currentUserId = useAuthStore((s) => s.user?.id);
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [allChats, setAllChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [callLog, setCallLog] = useState<CallRecord[]>([]);
  const [globalIncomingCall, setGlobalIncomingCall] = useState<{
    type: "audio" | "video";
    from: string;
    conversationId: string;
    callId?: string;
  } | null>(null);
  const [pendingAcceptedCall, setPendingAcceptedCall] = useState<{
    type: "audio" | "video";
    callId?: string;
    callerId?: string;
    participantIds?: string[];
    authToken?: string;
  } | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(
    searchParams.get("chat")
  );
  const [openCreateGroupNonce, setOpenCreateGroupNonce] = useState(0);
  const activeChat = allChats.find((c) => c.id === activeChatId);
  const playNotification = useNotificationSound();
  const { notify: sendDesktopNotification } = useDesktopNotification();
  const isLikelyParticipantRollupName = useCallback((name: any, conv: any) => {
    if (typeof name !== "string") return false;
    const trimmed = name.trim();
    if (!trimmed || !trimmed.includes(",")) return false;

    const parts = Array.isArray(conv?.participants) ? conv.participants : [];
    if (parts.length < 2) return false;

    const participantNames = new Set(
      parts
        .map((p: any) => String(p?.name ?? "").trim().toLowerCase())
        .filter((n: string) => n.length > 0)
    );
    if (participantNames.size < 2) return false;

    const tokens = trimmed
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0);
    if (tokens.length < 2) return false;

    const matched = tokens.filter((t) => participantNames.has(t)).length;
    return matched >= Math.max(2, Math.ceil(tokens.length * 0.8));
  }, []);
  const getExplicitGroupName = useCallback((conv: any) => {
    const candidates = [
      conv?.group_name,
      conv?.groupName,
      conv?.group_title,
      conv?.groupTitle,
      conv?.subject,
      conv?.conversation_name,
      conv?.conversationName,
      conv?.group?.name,
      conv?.group?.title,
      conv?.group?.group_name,
      conv?.meta?.group_name,
      conv?.metadata?.group_name,
      conv?.settings?.group_name,
      conv?.title,
    ];

    for (const candidate of candidates) {
      if (typeof candidate === "string" && candidate.trim().length > 0) {
        return candidate.trim();
      }
    }

    if (
      typeof conv?.name === "string" &&
      conv.name.trim().length > 0 &&
      !isLikelyParticipantRollupName(conv.name, conv)
    ) {
      return conv.name.trim();
    }

    return undefined;
  }, [isLikelyParticipantRollupName]);
  const isGroupConversation = useCallback((conv: any) => {
    if (typeof conv?.is_group === "boolean") return conv.is_group;
    const type = String(conv?.type ?? conv?.conversation_type ?? "").toLowerCase();
    if (type === "group") return true;
    if (type === "private" || type === "direct") return false;
    const possibleGroupName = conv?.name ?? conv?.title ?? conv?.group_name ?? conv?.groupName;
    if (possibleGroupName && String(possibleGroupName).trim().length > 0) return true;
    return false;
  }, []);
  const resolveConversationName = useCallback(
    (conv: any, isGroup: boolean) => {
      if (isGroup) {
        const explicitName = getExplicitGroupName(conv);

        if (explicitName && String(explicitName).trim().length > 0) {
          return String(explicitName).trim();
        }

        const participants = Array.isArray(conv?.participants) ? conv.participants : [];
        const others = participants
          .filter((p: any) => p?.id?.toString?.() !== currentUserId?.toString())
          .map((p: any) => p?.name)
          .filter((n: any) => typeof n === "string" && n.trim().length > 0);

        if (others.length > 0) {
          return others.slice(0, 3).join(", ");
        }

        return "Group";
      }

      const participants = Array.isArray(conv?.participants) ? conv.participants : [];
      const otherParticipant = participants.find(
        (p: any) => p?.id?.toString?.() !== currentUserId?.toString()
      );
      return otherParticipant?.name || conv?.name || conv?.title || "Unknown";
    },
    [currentUserId, getExplicitGroupName]
  );

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const raw = await fetchConversations();
        const arr = Array.isArray(raw)
          ? raw
          : raw?.conversations ?? raw?.data?.conversations ?? raw?.data ?? [];
        // Map API response to Chat shape
        const chats: Chat[] = (arr as any[]).map((conv) => {
          const group = isGroupConversation(conv);
          const explicitGroupName = group ? getExplicitGroupName(conv) : undefined;
          return ({
          id: conv.id?.toString(),
          type: group ? "group" : "private",
          name: resolveConversationName(conv, group),
          title: conv.title || undefined,
          groupName: explicitGroupName || undefined,
          groupDescription: conv.group_description || conv.groupDescription || undefined,
          groupBanner: conv.group_banner || conv.groupBanner || undefined,
          groupLogo: conv.group_logo || conv.groupLogo || undefined,
          participants: conv.participants?.map((p: any) => p.id?.toString()) || [],
          participantDetails: conv.participants?.map((p: any) => ({
            id: p.id?.toString(),
            name: p.name || "Unknown",
            avatar: p.avatar || undefined,
            online: p.online ?? false,
            lastSeen: p.last_seen || undefined,
            status: p.status || undefined,
            role: p.pivot?.role || p.role || undefined,
          })) || [],
          lastMessage: conv.last_message
            ? {
                id: conv.last_message.id?.toString(),
                chatId: conv.id?.toString(),
                senderId: conv.last_message.sender_id?.toString(),
                text: conv.last_message.body || conv.last_message.text || "",
                timestamp: conv.last_message.created_at
                  ? new Date(conv.last_message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : "",
                status: "delivered" as const,
                type: conv.last_message.type || "text",
              }
            : undefined,
          unreadCount: conv.unread_count || 0,
          avatar: conv.group_logo || conv.groupLogo || conv.avatar || undefined,
          isTyping: false,
        })});
        setAllChats(chats);
      } catch (err) {
        console.warn("[ChatPage] Failed to fetch conversations:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [getExplicitGroupName, isGroupConversation, resolveConversationName]);

  // Update browser tab title with unread badge count
  const totalUnread = useMemo(() => allChats.reduce((sum, c) => sum + (c.unreadCount || 0), 0), [allChats]);
  useEffect(() => {
    document.title = totalUnread > 0 ? `(${totalUnread}) Dozi` : "Dozi";
    return () => { document.title = "Dozi"; };
  }, [totalUnread]);

  useEffect(() => {
    const chatParam = searchParams.get("chat");
    const shouldOpenCreateGroup = searchParams.get("createGroup") === "1";
    let shouldClearQuery = false;

    if (chatParam && allChats.find((c) => c.id === chatParam)) {
      if (chatParam !== activeChatId) {
        setActiveChatId(chatParam);
      }
      shouldClearQuery = true;
    }

    if (shouldOpenCreateGroup) {
      setOpenCreateGroupNonce((n) => n + 1);
      shouldClearQuery = true;
    }

    if (shouldClearQuery) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, allChats, activeChatId]);

  // Clear unread count when selecting a chat
  const handleSelectChat = useCallback((chatId: string | null) => {
    setActiveChatId(chatId);
    if (chatId) {
      setAllChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
      );
    }
  }, []);

  const handleGroupCreated = (chat: Chat) => {
    setAllChats((prev) => {
      const existingIndex = prev.findIndex((c) => c.id === chat.id);
      if (existingIndex >= 0) {
        const next = [...prev];
        next[existingIndex] = { ...next[existingIndex], ...chat };
        const [updated] = next.splice(existingIndex, 1);
        next.unshift(updated);
        return next;
      }
      return [chat, ...prev];
    });
    handleSelectChat(chat.id);
  };

  // Listen for new conversations via Pusher user channel
  useUserChannel({
    onNewConversation: useCallback((conversation: any) => {
      const rawConversation =
        conversation?.conversation ??
        conversation?.data?.conversation ??
        conversation?.data ??
        conversation;
      const chat: Chat = {
        id: rawConversation?.id?.toString(),
        type: isGroupConversation(rawConversation) ? "group" : "private",
        name: resolveConversationName(
          rawConversation,
          isGroupConversation(rawConversation)
        ),
        title: rawConversation?.title || undefined,
        groupName: getExplicitGroupName(rawConversation),
        groupDescription: rawConversation?.group_description || rawConversation?.groupDescription || undefined,
        groupBanner: rawConversation?.group_banner || rawConversation?.groupBanner || undefined,
        groupLogo: rawConversation?.group_logo || rawConversation?.groupLogo || undefined,
        participants: rawConversation?.participants?.map((p: any) => p.id?.toString()) || [],
        participantDetails: rawConversation?.participants?.map((p: any) => ({
          id: p.id?.toString(),
          name: p.name || "Unknown",
          avatar: p.avatar || undefined,
          online: p.online ?? false,
          lastSeen: p.last_seen || undefined,
          status: p.status || undefined,
          role: p.pivot?.role || p.role || undefined,
        })) || [],
        unreadCount: 0,
        avatar: rawConversation?.group_logo || rawConversation?.groupLogo || rawConversation?.avatar || undefined,
        isTyping: false,
      };
      if (!chat.id) return;
      setAllChats((prev) => {
        if (prev.find((c) => c.id === chat.id)) return prev;
        return [chat, ...prev];
      });
    }, [getExplicitGroupName, isGroupConversation, resolveConversationName]),
    onIncomingCall: useCallback((data: { type: "audio" | "video"; from: string; conversationId: string; roomName?: string }) => {
      // Only show if not already in a call (active chat with call running)
      if (globalIncomingCall) return;

      let conversationId = (data.conversationId || "").trim();

      // Some backend payloads send conversation_id: null; try to infer the conversation from the caller.
      if (!conversationId) {
        const from = (data.from || "").toString();
        const inferred = allChats.find((c) =>
          c.participantDetails?.some((p) => p.id?.toString() === from) ||
          c.participants?.some((pid) => pid?.toString() === from)
        );
        if (inferred?.id) conversationId = inferred.id;
      }

      if (!conversationId) {
        console.warn("[UserChannel] Incoming call missing conversationId; cannot open call.", data);
        toast({
          title: "Incoming call",
          description: "Couldn't open the call because the server didn't include a conversation id.",
        });
        return;
      }

      setGlobalIncomingCall({
        ...data,
        conversationId,
        callId: data.roomName || conversationId,
      });
      try {
        localStorage.setItem(
          `dozi:ongoing-call:${conversationId}`,
          JSON.stringify({
            type: data.type,
            from: data.from,
            roomName: data.roomName || conversationId,
            callerId: data.from,
            callId: data.roomName || conversationId,
            conversationId,
            updatedAt: Date.now(),
          })
        );
      } catch {}
    }, [globalIncomingCall, allChats, toast]),
    onNewMessage: useCallback((message: any) => {
      const chatId = message.conversation_id?.toString()
        ?? message.conversation?.id?.toString()
        ?? message.chatId?.toString();
      if (!chatId) return;

      const isMine = message.is_me || message.sender_id?.toString() === currentUserId?.toString();
      if (chatId !== activeChatId && !isMine) {
        playNotification();
        const senderName = message.sender?.name || "Someone";
        const body = message.body || message.text || "Sent a message";
        sendDesktopNotification(senderName, body);
      }

      setAllChats((prev) => {
        const updated = prev.map((chat) => {
          if (chat.id !== chatId) return chat;
          const incomingId = message.id?.toString();
          if (incomingId && chat.lastMessage?.id === incomingId) return chat;

          return {
            ...chat,
            lastMessage: {
              id: incomingId ?? `msg-${Date.now()}`,
              chatId,
              senderId: message.is_me ? (currentUserId || "me") : (message.sender?.id?.toString() ?? message.sender_id?.toString() ?? "unknown"),
              text: message.body ?? message.text ?? "",
              timestamp: message.created_at
                ? new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                : new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              status: "delivered" as const,
              type: message.type ?? "text",
            },
            unreadCount: chatId === activeChatId ? 0 : (chat.unreadCount || 0) + 1,
            isTyping: false,
          };
        });

        const chatIndex = updated.findIndex((c) => c.id === chatId);
        if (chatIndex > 0) {
          const [movedChat] = updated.splice(chatIndex, 1);
          updated.unshift(movedChat);
        }
        return updated;
      });
    }, [activeChatId, currentUserId, playNotification, sendDesktopNotification]),
    onMessageUpdated: useCallback((message: any) => {
      const chatId = message.conversation_id?.toString()
        ?? message.conversation?.id?.toString()
        ?? message.chatId?.toString();
      const updatedId = message.id?.toString();
      if (!chatId || !updatedId) return;

      setAllChats((prev) =>
        prev.map((chat) => {
          if (chat.id !== chatId || chat.lastMessage?.id !== updatedId) return chat;
          return {
            ...chat,
            lastMessage: {
              ...chat.lastMessage,
              text: message.body ?? message.text ?? chat.lastMessage.text,
            },
          };
        })
      );
    }, []),
  });

  // Subscribe to all conversation channels for live last-message + typing updates
  const chatIds = useMemo(() => allChats.map((c) => c.id), [allChats]);

  useChatListChannels({
    chatIds,
    onNewMessage: useCallback((chatId: string, message: any) => {
      // Play sound if message is not in the active chat and not sent by us
      const isMine = message.is_me || message.sender_id?.toString() === currentUserId?.toString();
      if (chatId !== activeChatId && !isMine) {
        playNotification();
        const senderName = message.sender?.name || "Someone";
        const body = message.body || message.text || "Sent a message";
        sendDesktopNotification(senderName, body);
      }
      setAllChats((prev) => {
        const updated = prev.map((chat) => {
          if (chat.id !== chatId) return chat;
          return {
            ...chat,
            lastMessage: {
              id: message.id?.toString() ?? `msg-${Date.now()}`,
              chatId,
              senderId: message.is_me ? (currentUserId || "me") : (message.sender?.id?.toString() ?? message.sender_id?.toString() ?? "unknown"),
              text: message.body ?? message.text ?? "",
              timestamp: message.created_at
                ? new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                : new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              status: "delivered" as const,
              type: message.type ?? "text",
            },
            unreadCount: chatId === activeChatId ? 0 : (chat.unreadCount || 0) + 1,
            isTyping: false,
          };
        });
        // Move chat with new message to top
        const chatIndex = updated.findIndex((c) => c.id === chatId);
        if (chatIndex > 0) {
          const [movedChat] = updated.splice(chatIndex, 1);
          updated.unshift(movedChat);
        }
        return updated;
      });
    }, [activeChatId, currentUserId, playNotification, sendDesktopNotification]),
    onTyping: useCallback((chatId: string, userId: string, isTyping: boolean = true) => {
      if (userId === "me" || userId === currentUserId?.toString()) return;
      setAllChats((prev) =>
        prev.map((chat) =>
          chat.id === chatId ? { ...chat, isTyping } : chat
        )
      );
      if (isTyping) {
        // Fallback clear in case stop-typing event is missed.
        setTimeout(() => {
          setAllChats((prev) =>
            prev.map((chat) =>
              chat.id === chatId ? { ...chat, isTyping: false } : chat
            )
          );
        }, 3000);
      }
    }, [currentUserId]),
  });

  // Build a contact name map from all conversation participants
  const contactNames = useMemo(() => {
    const map: Record<string, string> = {};
    allChats.forEach((chat) => {
      chat.participantDetails?.forEach((p) => {
        if (p.id !== currentUserId && p.id !== "me") {
          map[p.id] = p.name;
        }
      });
    });
    return map;
  }, [allChats, currentUserId]);

  const handleCallEnded = (record: CallRecord) => {
    setCallLog((prev) => [record, ...prev]);
  };

  const handleGlobalCallAccept = useCallback(() => {
    if (!globalIncomingCall) return;
    // Store the call info so ChatView can auto-accept when it mounts
    setPendingAcceptedCall({
      type: globalIncomingCall.type,
      callId: globalIncomingCall.callId || globalIncomingCall.conversationId,
      callerId: globalIncomingCall.from,
      participantIds: globalIncomingCall.from ? [globalIncomingCall.from] : [],
    });
    // Navigate to the conversation so ChatView picks up the call
    handleSelectChat(globalIncomingCall.conversationId);
    try {
      localStorage.setItem(
        `dozi:ongoing-call:${globalIncomingCall.conversationId}`,
        JSON.stringify({
          type: globalIncomingCall.type,
          from: globalIncomingCall.from,
          roomName: globalIncomingCall.callId || globalIncomingCall.conversationId,
          callerId: globalIncomingCall.from,
          callId: globalIncomingCall.callId || globalIncomingCall.conversationId,
          conversationId: globalIncomingCall.conversationId,
          updatedAt: Date.now(),
        })
      );
    } catch {}
    setGlobalIncomingCall(null);
  }, [globalIncomingCall, handleSelectChat]);

  const handleGlobalCallReject = useCallback(async () => {
    if (!globalIncomingCall) return;
    try {
      if (globalIncomingCall.callId && globalIncomingCall.from) {
        await endCall({ call_id: globalIncomingCall.callId, participant_ids: [globalIncomingCall.from] });
      }
    } catch (err) {
      console.warn("[GlobalCall] Failed to reject:", err);
    }
    try {
      localStorage.removeItem(`dozi:ongoing-call:${globalIncomingCall.conversationId}`);
    } catch {}
    setGlobalIncomingCall(null);
  }, [globalIncomingCall]);

  // Resolve caller name from contacts
  const globalCallerName = useMemo(() => {
    if (!globalIncomingCall) return "";
    return contactNames[globalIncomingCall.from] || globalIncomingCall.from || "Unknown";
  }, [globalIncomingCall, contactNames]);

  return (
    <>
      {/* Global incoming call notification */}
      {globalIncomingCall && (
        <IncomingCallNotification
          name={globalCallerName}
          type={globalIncomingCall.type}
          onAccept={handleGlobalCallAccept}
          onReject={handleGlobalCallReject}
        />
      )}
      <div className="flex h-screen w-full overflow-hidden">
        <div
          className={cn(
            "w-full md:w-[360px] lg:w-[400px] flex-shrink-0 border-r border-border flex flex-col",
            activeChatId && "hidden md:flex"
          )}
        >
          {loading ? (
            <div className="flex items-center justify-center h-full bg-dozi-sidebar">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ChatList
              chats={allChats}
              activeChatId={activeChatId}
              onSelectChat={handleSelectChat}
              onGroupCreated={handleGroupCreated}
              openCreateGroupNonce={openCreateGroupNonce}
              callHistory={callLog}
              contactNames={contactNames}
            />
          )}
        </div>

        <div className="flex-1 min-w-0 flex">
          {activeChat ? (
            <div className="w-full">
              <ChatView
                key={activeChat.id}
                chat={activeChat}
                onBack={() => handleSelectChat(null)}
                onCallEnded={handleCallEnded}
                pendingAcceptedCall={pendingAcceptedCall}
                onPendingCallConsumed={() => setPendingAcceptedCall(null)}
              />
            </div>
          ) : (
            <EmptyChat onStartChat={() => setActiveChatId(allChats[0]?.id || null)} />
          )}
        </div>
      </div>
    </>
  );
};

export default ChatPage;
