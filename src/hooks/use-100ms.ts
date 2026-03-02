import { useCallback, useEffect, useRef } from "react";
import {
  useHMSActions,
  useHMSStore,
  selectIsConnectedToRoom,
  selectLocalPeer,
  selectPeers,
  selectIsLocalAudioEnabled,
  selectIsLocalVideoEnabled,
} from "@100mslive/react-sdk";

interface Use100msOptions {
  type: "audio" | "video";
  onConnected?: () => void;
  onDisconnected?: () => void;
}

export function use100ms({ type, onConnected, onDisconnected }: Use100msOptions) {
  const hmsActions = useHMSActions();
  const isConnected = useHMSStore(selectIsConnectedToRoom);
  const localPeer = useHMSStore(selectLocalPeer);
  const peers = useHMSStore(selectPeers);
  const isAudioEnabled = useHMSStore(selectIsLocalAudioEnabled);
  const isVideoEnabled = useHMSStore(selectIsLocalVideoEnabled);

  const onConnectedRef = useRef(onConnected);
  const onDisconnectedRef = useRef(onDisconnected);
  const wasConnectedRef = useRef(false);

  useEffect(() => { onConnectedRef.current = onConnected; }, [onConnected]);
  useEffect(() => { onDisconnectedRef.current = onDisconnected; }, [onDisconnected]);

  // Track connection state changes
  useEffect(() => {
    if (isConnected && !wasConnectedRef.current) {
      wasConnectedRef.current = true;
      onConnectedRef.current?.();
    }
    if (!isConnected && wasConnectedRef.current) {
      wasConnectedRef.current = false;
      onDisconnectedRef.current?.();
    }
  }, [isConnected]);

  const join = useCallback(async (authToken: string, userName: string) => {
    console.log("[100ms] Joining room...");
    await hmsActions.join({
      authToken,
      userName,
      settings: {
        isAudioMuted: false,
        isVideoMuted: type !== "video",
      },
    });
    console.log("[100ms] Joined room successfully");
  }, [hmsActions, type]);

  const leave = useCallback(async () => {
    console.log("[100ms] Leaving room...");
    await hmsActions.leave();
    console.log("[100ms] Left room");
  }, [hmsActions]);

  const toggleMute = useCallback(async () => {
    await hmsActions.setLocalAudioEnabled(!isAudioEnabled);
  }, [hmsActions, isAudioEnabled]);

  const toggleVideo = useCallback(async () => {
    await hmsActions.setLocalVideoEnabled(!isVideoEnabled);
  }, [hmsActions, isVideoEnabled]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (wasConnectedRef.current) {
        hmsActions.leave().catch(() => {});
      }
    };
  }, [hmsActions]);

  return {
    isConnected,
    localPeer,
    peers,
    isMuted: !isAudioEnabled,
    isVideoOn: isVideoEnabled,
    join,
    leave,
    toggleMute,
    toggleVideo,
    status: isConnected ? "connected" as const : "idle" as const,
  };
}
