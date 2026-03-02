import { useEffect, useRef } from "react";
import { subscribeToChannel } from "@/lib/pusher";
import type { Message } from "@/types/chat";

/**
 * Subscribes to Pusher events for a specific chat channel.
 *
 * Expected Laravel broadcast events:
 * - MessageSent        → new message in the chat
 * - MessageRead        → read receipt update
 * - UserTyping         → someone is typing
 * - MessageDeleted     → a message was deleted
 *
 * Channel: `chat.{chatId}` (use `private-chat.{chatId}` with auth)
 */
interface UseChatChannelOptions {
  chatId: string;
  onNewMessage?: (message: Message) => void;
  onTyping?: (userId: string, isTyping?: boolean) => void;
  onMessageRead?: (data: { messageId: string; userId: string }) => void;
  onMessageDeleted?: (messageId: string) => void;
}

export function useChatChannel({
  chatId,
  onNewMessage,
  onTyping,
  onMessageRead,
  onMessageDeleted,
}: UseChatChannelOptions) {
  // Stable refs so we don't re-subscribe on callback changes
  const onNewMessageRef = useRef(onNewMessage);
  const onTypingRef = useRef(onTyping);
  const onMessageReadRef = useRef(onMessageRead);
  const onMessageDeletedRef = useRef(onMessageDeleted);

  useEffect(() => { onNewMessageRef.current = onNewMessage; }, [onNewMessage]);
  useEffect(() => { onTypingRef.current = onTyping; }, [onTyping]);
  useEffect(() => { onMessageReadRef.current = onMessageRead; }, [onMessageRead]);
  useEffect(() => { onMessageDeletedRef.current = onMessageDeleted; }, [onMessageDeleted]);

  useEffect(() => {
    if (!chatId) return;

    const channelName = `private-conversation.${chatId}`;
    const channel = subscribeToChannel(channelName);
    const presenceTypingChannelName = `presence-conversation.${chatId}`;
    const presenceTypingChannel = subscribeToChannel(presenceTypingChannelName);
    const messageEvents = ["message.sent", "MessageSent", "App\\Events\\MessageSent"];

    const onMsg = (data: any) => {
      const msg = data?.message ?? data;
      if (!msg) return;
      onNewMessageRef.current?.(msg);
    };

    const onType = (data: any) => {
      const userId = data?.userId?.toString?.() ?? data?.user_id?.toString?.();
      if (!userId) return;
      const isTyping = data?.isTyping ?? data?.is_typing ?? true;
      onTypingRef.current?.(userId, Boolean(isTyping));
    };

    const onRead = (data: any) => {
      const messageId = data?.messageId?.toString?.() ?? data?.message_id?.toString?.();
      const userId = data?.userId?.toString?.() ?? data?.user_id?.toString?.();
      if (!messageId || !userId) return;
      onMessageReadRef.current?.({ messageId, userId });
    };

    const onDeleted = (data: any) => {
      const messageId = data?.messageId?.toString?.() ?? data?.message_id?.toString?.();
      if (!messageId) return;
      onMessageDeletedRef.current?.(messageId);
    };

    channel.bind("pusher:subscription_succeeded", () => {
      console.log("[ChatChannel] Subscribed:", channelName);
    });
    channel.bind("pusher:subscription_error", (err: any) => {
      console.error("[ChatChannel] Subscription failed:", channelName, err);
    });

    messageEvents.forEach((event) => channel.bind(event, onMsg));
    channel.bind("user.typing", onType);
    channel.bind("UserTyping", onType);
    presenceTypingChannel.bind("typing", onType);
    channel.bind("message.read", onRead);
    channel.bind("MessageRead", onRead);
    channel.bind("message.deleted", onDeleted);
    channel.bind("MessageDeleted", onDeleted);


    return () => {
      messageEvents.forEach((event) => channel.unbind(event, onMsg));
      channel.unbind("user.typing", onType);
      channel.unbind("UserTyping", onType);
      presenceTypingChannel.unbind("typing", onType);
      channel.unbind("message.read", onRead);
      channel.unbind("MessageRead", onRead);
      channel.unbind("message.deleted", onDeleted);
      channel.unbind("MessageDeleted", onDeleted);
      channel.unbind("pusher:subscription_succeeded");
      channel.unbind("pusher:subscription_error");
    };
  }, [chatId]);
}
