import { useEffect, useRef } from "react";
import { subscribeToChannel, unsubscribeFromChannel } from "@/lib/pusher";

/**
 * Subscribes to Pusher events for call signaling.
 *
 * Channel: `private-call.{chatId}`
 */
interface UseCallChannelOptions {
  chatId: string;
  onIncomingCall?: (data: { type: "audio" | "video"; from: string; roomName: string }) => void;
  onSignal?: (signal: unknown) => void;
  onCallEnded?: (data?: unknown) => void;
  onCallRejected?: (data?: unknown) => void;
  onCallAccepted?: (data?: unknown) => void;
}

export function useCallChannel({
  chatId,
  onIncomingCall,
  onSignal,
  onCallEnded,
  onCallRejected,
  onCallAccepted,
}: UseCallChannelOptions) {
  const onIncomingCallRef = useRef(onIncomingCall);
  const onSignalRef = useRef(onSignal);
  const onCallEndedRef = useRef(onCallEnded);
  const onCallRejectedRef = useRef(onCallRejected);
  const onCallAcceptedRef = useRef(onCallAccepted);

  useEffect(() => {
    onIncomingCallRef.current = onIncomingCall;
  }, [onIncomingCall]);
  useEffect(() => {
    onSignalRef.current = onSignal;
  }, [onSignal]);
  useEffect(() => {
    onCallEndedRef.current = onCallEnded;
  }, [onCallEnded]);
  useEffect(() => {
    onCallRejectedRef.current = onCallRejected;
  }, [onCallRejected]);
  useEffect(() => {
    onCallAcceptedRef.current = onCallAccepted;
  }, [onCallAccepted]);

  useEffect(() => {
    if (!chatId) return;

    const channelName = `private-call.${chatId}`;
    const channel = subscribeToChannel(channelName);

    const onIncoming = (data: unknown) => {
      const payload = (data ?? {}) as Record<string, unknown>;
      const typeRaw = payload.type;
      const type = typeRaw === "voice" ? "audio" : (typeRaw === "video" ? "video" : "audio");
      const from =
        (payload.from as string | number | undefined)?.toString?.() ??
        (payload.caller_id as string | number | undefined)?.toString?.() ??
        "";
      const roomName =
        (payload.roomName as string | undefined) ??
        (payload.call_id as string | number | undefined)?.toString?.() ??
        (payload.conversation_id as string | number | undefined)?.toString?.() ??
        chatId;
      onIncomingCallRef.current?.({ type, from, roomName });
    };

    const onSignalEvent = (data: { signal?: unknown }) => {
      onSignalRef.current?.(data?.signal);
    };

    const onEnded = (data?: unknown) => {
      onCallEndedRef.current?.(data);
    };
    const onRejected = (data?: unknown) => {
      onCallRejectedRef.current?.(data);
    };
    const onAccepted = (data?: unknown) => {
      onCallAcceptedRef.current?.(data);
    };

    const endedEvents = ["call.ended", "call.end", "CallEnded", "App\\Events\\CallEnded"];
    const rejectedEvents = ["call.rejected", "call.reject", "CallRejected", "App\\Events\\CallRejected"];
    const acceptedEvents = ["call.accepted", "call.answer", "CallAccepted", "App\\Events\\CallAccepted"];

    channel.bind("call.incoming", onIncoming);
    channel.bind("call.initiated", onIncoming);
    channel.bind("call.signal", onSignalEvent);
    endedEvents.forEach((event) => channel.bind(event, onEnded));
    rejectedEvents.forEach((event) => channel.bind(event, onRejected));
    acceptedEvents.forEach((event) => channel.bind(event, onAccepted));

    return () => {
      channel.unbind("call.incoming", onIncoming);
      channel.unbind("call.initiated", onIncoming);
      channel.unbind("call.signal", onSignalEvent);
      endedEvents.forEach((event) => channel.unbind(event, onEnded));
      rejectedEvents.forEach((event) => channel.unbind(event, onRejected));
      acceptedEvents.forEach((event) => channel.unbind(event, onAccepted));
      unsubscribeFromChannel(channelName);
    };
  }, [chatId]);
}
