import { useEffect, useRef } from "react";
import { subscribeToChannel, unsubscribeFromChannel } from "@/lib/pusher";

/**
 * Subscribes to multiple conversation channels to listen for new messages.
 * Used at the chat list level to update last message previews in real-time.
 *
 * Channel: `private-conversation.{chatId}`
 * Event: `MessageSent`
 */
interface UseChatListChannelsOptions {
  chatIds: string[];
  onNewMessage?: (chatId: string, message: any) => void;
  onTyping?: (chatId: string, userId: string, isTyping?: boolean) => void;
}

export function useChatListChannels({
  chatIds,
  onNewMessage,
  onTyping,
}: UseChatListChannelsOptions) {
  const onNewMessageRef = useRef(onNewMessage);
  const onTypingRef = useRef(onTyping);

  useEffect(() => { onNewMessageRef.current = onNewMessage; }, [onNewMessage]);
  useEffect(() => { onTypingRef.current = onTyping; }, [onTyping]);

  useEffect(() => {
    if (!chatIds.length) return;

    const bindings: Array<{ channelName: string; channel: any; handlers: Record<string, Function> }> = [];

    chatIds.forEach((chatId) => {
      const channelName = `private-conversation.${chatId}`;
      const channel = subscribeToChannel(channelName);
      const presenceTypingChannelName = `presence-conversation.${chatId}`;
      const presenceTypingChannel = subscribeToChannel(presenceTypingChannelName);
      const messageEvents = ["message.sent", "MessageSent", "App\\Events\\MessageSent"];

      const onMsg = (data: any) => {
        const msg = data?.message ?? data;
        if (!msg) return;
        onNewMessageRef.current?.(chatId, msg);
      };
      const onType = (data: any) => {
        const userId = data?.userId?.toString?.() ?? data?.user_id?.toString?.();
        if (!userId) return;
        const isTyping = data?.isTyping ?? data?.is_typing ?? true;
        onTypingRef.current?.(chatId, userId, Boolean(isTyping));
      };

      messageEvents.forEach((event) => channel.bind(event, onMsg));
      channel.bind("user.typing", onType);
      channel.bind("UserTyping", onType);
      presenceTypingChannel.bind("typing", onType);

      const handlers: Record<string, Function> = {
        "user.typing": onType,
        UserTyping: onType,
      };
      messageEvents.forEach((event) => {
        handlers[event] = onMsg;
      });

      bindings.push({ channelName, channel: presenceTypingChannel, handlers: { typing: onType } });
      bindings.push({ channelName, channel, handlers });
    });

    return () => {
      // Only unbind our specific handlers — don't unsubscribe the channel
      // so other hooks (useChatChannel in ChatView) keep their bindings alive
      bindings.forEach(({ channel, handlers }) => {
        Object.entries(handlers).forEach(([event, fn]) => {
          channel.unbind(event, fn);
        });
      });
    };
  }, [chatIds.join(",")]); // re-subscribe when chat list changes
}
