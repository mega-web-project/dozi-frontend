import { useEffect, useRef, useState } from "react";
import { subscribeToChannel } from "@/lib/pusher";
import { useAuthStore } from "@/stores/authStore";
import type { Chat, Message } from "@/types/chat";

interface UseUserChannelOptions {
  onNewConversation?: (conversation: Chat) => void;
  onNewMessage?: (message: Message) => void;
  onMessageUpdated?: (message: Message) => void;
  onIncomingCall?: (data: { type: "audio" | "video"; from: string; conversationId: string; roomName?: string }) => void;
}

export function useUserChannel({ onNewConversation, onNewMessage, onMessageUpdated, onIncomingCall }: UseUserChannelOptions) {
  const [userId, setUserId] = useState<string | undefined>(() => useAuthStore.getState().user?.id);
  const onNewConversationRef = useRef(onNewConversation);
  const onNewMessageRef = useRef(onNewMessage);
  const onMessageUpdatedRef = useRef(onMessageUpdated);
  const onIncomingCallRef = useRef(onIncomingCall);

  useEffect(() => { onNewConversationRef.current = onNewConversation; }, [onNewConversation]);
  useEffect(() => { onNewMessageRef.current = onNewMessage; }, [onNewMessage]);
  useEffect(() => { onMessageUpdatedRef.current = onMessageUpdated; }, [onMessageUpdated]);
  useEffect(() => { onIncomingCallRef.current = onIncomingCall; }, [onIncomingCall]);
  useEffect(() => {
    const unsubscribe = useAuthStore.subscribe((state) => {
      const nextUserId = state.user?.id;
      setUserId((prev) => (prev === nextUserId ? prev : nextUserId));
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!userId) return;

    // Subscribe to both public and private user channels for backend compatibility.
    const channelNames = [`user.${userId}`, `private-user.${userId}`];
    const channels = channelNames.map((name) => subscribeToChannel(name));
    const seenCallEvents = new Set<string>();
    const messageEvents = ["message.sent", "MessageSent", "App\\Events\\MessageSent"];
    const updatedMessageEvents = ["message.updated", "MessageUpdated", "App\\Events\\MessageUpdated"];

    const onConversationNew = (data: { conversation: Chat }) => {
      console.log("[UserChannel] New conversation received:", data);
      onNewConversationRef.current?.(data.conversation);
    };

    const onMsg = (data: any) => {
      const msg = data?.message ?? data;
      if (!msg) return;
      console.log("[UserChannel] New message received:", data);
      onNewMessageRef.current?.(msg);
    };

    const onCallInitiated = (data: any) => {
      const key = `${data?.call_id ?? ""}:${data?.conversation_id ?? ""}:${data?.caller_id ?? ""}`;
      if (seenCallEvents.has(key)) return;
      seenCallEvents.add(key);
      setTimeout(() => seenCallEvents.delete(key), 5000);

      console.log("[UserChannel] call.initiated event:", data);
      onIncomingCallRef.current?.({
        type: data.type === "voice" ? "audio" : data.type,
        from: data.caller_id?.toString(),
        conversationId: data.conversation_id?.toString() ?? "",
        roomName: data.call_id?.toString?.() ?? data.conversation_id?.toString?.(),
      });
    };

    const onMsgUpdated = (data: any) => {
      const msg = data?.message ?? data;
      if (!msg) return;
      console.log("[UserChannel] Message updated received:", data);
      onMessageUpdatedRef.current?.(msg);
    };

    channels.forEach((channel) => {
      channel.bind("conversation.new", onConversationNew);
      messageEvents.forEach((event) => channel.bind(event, onMsg));
      updatedMessageEvents.forEach((event) => channel.bind(event, onMsgUpdated));
      channel.bind("call.initiated", onCallInitiated);
    });

    return () => {
      channels.forEach((channel) => {
        channel.unbind("conversation.new", onConversationNew);
        messageEvents.forEach((event) => channel.unbind(event, onMsg));
        updatedMessageEvents.forEach((event) => channel.unbind(event, onMsgUpdated));
        channel.unbind("call.initiated", onCallInitiated);
      });
    };
  }, [userId]);
}
