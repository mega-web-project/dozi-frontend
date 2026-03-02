import { useState, useEffect, useRef, useCallback } from "react";
import { PhoneOff, Mic, MicOff, Volume2, Video, VideoOff, Minimize2, Maximize2, MonitorUp, PenLine, Eraser, X, Pin, UserPlus, Radio } from "lucide-react";
import {
  useVideo,
  selectLocalPeer,
  selectRemotePeers,
  selectIsPeerVideoEnabled,
  useHMSStore,
  useHMSActions,
  useCustomEvent,
  useScreenShare,
  useAutoplayError,
} from "@100mslive/react-sdk";
import { cn } from "@/lib/utils";
import { ChatAvatar } from "./Avatar";
import { use100ms } from "@/hooks/use-100ms";
import { useRingtone } from "@/hooks/use-ringtone";
import { endCall as apiEndCall, acceptCall as apiAcceptCall } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import { useToast } from "@/hooks/use-toast";

interface CallScreenProps {
  name: string;
  type: "audio" | "video";
  callId?: string;
  callerId?: string;
  participantIds?: string[];
  /** true when this user initiated the call */
  isInitiator: boolean;
  /** auth token from backend (100ms) */
  authToken?: string;
  pip?: boolean;
  onAddParticipants?: () => void;
  onEnd: () => void;
  onTogglePip?: () => void;
}

type WhiteboardEvent =
  | {
      kind: "draw";
      fromId: string;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      color: string;
      size: number;
    }
  | {
      kind: "clear";
      fromId: string;
    };

type RecordingEvent = {
  kind: "recording-started" | "recording-stopped";
  fromId: string;
  fromName: string;
};

/** Renders a single video track */
function PeerVideo({
  trackId,
  muted,
  className = "w-full h-full object-cover",
}: {
  trackId: string;
  muted?: boolean;
  className?: string;
}) {
  const { videoRef } = useVideo({ trackId });
  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={className}
    />
  );
}

function ParticipantTile({
  peer,
  isLocal,
  isPinned,
  onTogglePin,
}: {
  peer: any;
  isLocal?: boolean;
  isPinned?: boolean;
  onTogglePin?: () => void;
}) {
  const peerVideoEnabled = useHMSStore(selectIsPeerVideoEnabled(peer?.id));
  const canRenderVideo = Boolean(peer?.videoTrack) && peerVideoEnabled === true;
  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl bg-black/60">
      {canRenderVideo ? (
        <PeerVideo trackId={peer.videoTrack} muted={isLocal} />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-muted/40 to-black/50">
          <ChatAvatar name={peer?.name || "Participant"} size="lg" />
        </div>
      )}
      <div className="absolute left-2 bottom-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white">
        {isLocal ? "You" : peer?.name || "Participant"}
      </div>
      {onTogglePin && (
        <button
          onClick={onTogglePin}
          className={cn(
            "absolute right-2 top-2 rounded-full p-1.5 transition-colors",
            isPinned ? "bg-cyan-500/25 text-cyan-300" : "bg-black/45 text-white/85 hover:bg-black/60"
          )}
          title={isPinned ? "Unpin participant" : "Pin participant"}
        >
          <Pin className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function getGridClass(count: number) {
  if (count <= 1) return "grid-cols-1";
  if (count <= 4) return "grid-cols-2";
  if (count <= 9) return "grid-cols-3";
  return "grid-cols-4";
}

function ScreenShareVideo({ trackId }: { trackId: string }) {
  const { videoRef } = useVideo({ trackId });
  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      className="w-full h-full object-contain bg-black"
    />
  );
}

function RemoteAudioTrack({ trackId }: { trackId: string }) {
  const actions = useHMSActions();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !trackId) return;

    const nativeTrack = actions.getNativeTrackById(trackId);
    if (!nativeTrack) return;

    const stream = new MediaStream([nativeTrack]);
    el.srcObject = stream;
    el.volume = 1;
    void el.play().catch(() => {});

    return () => {
      if (el.srcObject) {
        el.srcObject = null;
      }
    };
  }, [actions, trackId]);

  return <audio ref={audioRef} autoPlay playsInline />;
}

export function CallScreen({
  name,
  type,
  callId,
  callerId,
  participantIds = [],
  isInitiator,
  authToken,
  pip,
  onAddParticipants,
  onEnd,
  onTogglePip,
}: CallScreenProps) {
  const currentUser = useAuthStore((s) => s.user);
  const [elapsed, setElapsed] = useState(0);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [showWhiteboard, setShowWhiteboard] = useState(false);
  const [whiteboardColor, setWhiteboardColor] = useState("#ffde59");
  const [whiteboardBrush, setWhiteboardBrush] = useState(3);
  const [tokenReady, setTokenReady] = useState(!!authToken);
  const [resolvedToken, setResolvedToken] = useState(authToken || "");
  const [pinnedPeerId, setPinnedPeerId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingStartedAt, setRecordingStartedAt] = useState<number | null>(null);
  const [recordingNowMs, setRecordingNowMs] = useState(Date.now());
  const [recordingNotice, setRecordingNotice] = useState<string | null>(null);
  const hasEndedRef = useRef(false);
  const hadRemotePeerRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boardWrapRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastSentAtRef = useRef(0);
  const recordingNoticeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const effectiveParticipantIds = participantIds.length > 0
    ? participantIds
    : (callerId ? [callerId] : []);

  // Draggable PiP state
  const [pipPos, setPipPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const pipRef = useRef<HTMLDivElement>(null);

  const localPeer = useHMSStore(selectLocalPeer);
  const remotePeers = useHMSStore(selectRemotePeers);
  const hmsActions = useHMSActions();
  const { toast } = useToast();
  const { error: autoplayError, unblockAudio, resetError } = useAutoplayError();
  const {
    amIScreenSharing,
    toggleScreenShare,
    screenShareVideoTrackId,
    screenSharingPeerName,
  } = useScreenShare();

  const {
    isConnected,
    isMuted,
    isVideoOn,
    join,
    leave,
    toggleMute,
    toggleVideo,
    status,
  } = use100ms({
    type,
    onConnected: () => console.log("[100ms] Call connected"),
    onDisconnected: () => console.log("[100ms] Call disconnected"),
  });

  const isRinging = !isConnected;
  useRingtone(isRinging && isInitiator);
  const hasRemotePeer = remotePeers.length > 0;
  const allPeers = [localPeer, ...remotePeers].filter(Boolean);
  const orderedPeers = pinnedPeerId
    ? [
        ...allPeers.filter((p: any) => p?.id === pinnedPeerId),
        ...allPeers.filter((p: any) => p?.id !== pinnedPeerId),
      ]
    : allPeers;
  const participantCount = allPeers.length;
  const isCallEstablished = isConnected && hasRemotePeer;
  const localId = localPeer?.id || currentUser?.id?.toString() || "me";
  const localRoleName =
    ((localPeer as any)?.roleName as string | undefined) ||
    ((localPeer as any)?.role?.name as string | undefined) ||
    "";
  const canRecord = isInitiator || /admin|host|moderator/i.test(localRoleName);
  const callStatus = !tokenReady
    ? "Connecting..."
    : isCallEstablished
    ? "Connected"
    : isInitiator
    ? "Ringing..."
    : "Waiting for answer...";

  const drawSegmentOnCanvas = useCallback(
    (x0: number, y0: number, x1: number, y1: number, color: string, size: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(x0 * canvas.width, y0 * canvas.height);
      ctx.lineTo(x1 * canvas.width, y1 * canvas.height);
      ctx.stroke();
    },
    []
  );

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  const showRecordingNotice = useCallback((text: string) => {
    setRecordingNotice(text);
    if (recordingNoticeTimeoutRef.current) {
      clearTimeout(recordingNoticeTimeoutRef.current);
    }
    recordingNoticeTimeoutRef.current = setTimeout(() => {
      setRecordingNotice(null);
      recordingNoticeTimeoutRef.current = null;
    }, 3000);
  }, []);

  const { sendEvent: sendWhiteboardEvent } = useCustomEvent<WhiteboardEvent>({
    type: "DOZI_WHITEBOARD_EVENT",
    onEvent: (evt) => {
      if (!evt) return;
      const localId = localPeer?.id || currentUser?.id?.toString() || "me";
      if (evt.fromId === localId) return;

      if (evt.kind === "clear") {
        clearCanvas();
        return;
      }

      drawSegmentOnCanvas(evt.x0, evt.y0, evt.x1, evt.y1, evt.color, evt.size);
    },
  });

  const { sendEvent: sendRecordingEvent } = useCustomEvent<RecordingEvent>({
    type: "DOZI_RECORDING_EVENT",
    onEvent: (evt) => {
      if (!evt || evt.fromId === localId) return;
      if (evt.kind === "recording-started") {
        setIsRecording(true);
        setRecordingStartedAt(Date.now());
        setRecordingNowMs(Date.now());
        showRecordingNotice(`${evt.fromName || "A participant"} started recording`);
        return;
      }
      setIsRecording(false);
      setRecordingStartedAt(null);
      setRecordingNowMs(Date.now());
      showRecordingNotice(`${evt.fromName || "A participant"} stopped recording`);
    },
  });

  useEffect(() => {
    return () => {
      if (recordingNoticeTimeoutRef.current) {
        clearTimeout(recordingNoticeTimeoutRef.current);
        recordingNoticeTimeoutRef.current = null;
      }
    };
  }, []);

  // If no token provided, callee requests one via acceptCall API
  useEffect(() => {
    if (authToken) {
      setResolvedToken(authToken);
      setTokenReady(true);
      return;
    }
    if (!isInitiator) {
      console.log("[Call] Callee requesting auth token via acceptCall API");
      if (!callId || !callerId) {
        console.error("[Call] Missing call metadata for acceptCall", { callId, callerId });
        return;
      }
      apiAcceptCall({ call_id: callId, caller_id: callerId })
        .then((res: any) => {
          const token = res?.auth_token || res?.data?.auth_token;
          if (token) {
            setResolvedToken(token);
            setTokenReady(true);
          } else {
            console.error("[Call] No auth_token in acceptCall response:", res);
          }
        })
        .catch((err) => console.error("[Call] acceptCall failed:", err));
    }
  }, [authToken, isInitiator, callId, callerId]);

  // Join the 100ms room once token is ready
  useEffect(() => {
    if (tokenReady && resolvedToken && !isConnected) {
      join(resolvedToken, currentUser?.name || "User").catch((err) =>
        console.error("[100ms] Join failed:", err)
      );
    }
  }, [tokenReady, resolvedToken, isConnected, join, currentUser?.name]);

  // Timer
  useEffect(() => {
    if (!isCallEstablished) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [isCallEstablished]);

  // Ensure remote audio is audible by default once connected.
  useEffect(() => {
    if (!isConnected) return;
    hmsActions.setVolume(speakerOn ? 100 : 0).catch(() => {});
  }, [isConnected, speakerOn, hmsActions]);

  // Fallback: if remote peer(s) leave entirely after the call was connected, end locally too.
  useEffect(() => {
    if (!isConnected) return;
    if (remotePeers.length > 0) {
      hadRemotePeerRef.current = true;
      return;
    }
    if (!hadRemotePeerRef.current) return;
    if (hasEndedRef.current) return;
    hasEndedRef.current = true;
    leave().catch(() => {});
    onEnd();
  }, [isConnected, remotePeers.length, leave, onEnd]);

  useEffect(() => {
    if (!showWhiteboard) return;

    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      const wrap = boardWrapRef.current;
      if (!canvas || !wrap) return;
      const { width, height } = wrap.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      const snapshot = canvas.toDataURL("image/png");
      canvas.width = Math.floor(width);
      canvas.height = Math.floor(height);

      const img = new Image();
      img.onload = () => {
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = snapshot;
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, [showWhiteboard]);

  // Auto-end unanswered outgoing call after 30 seconds.
  useEffect(() => {
    if (!isInitiator || isCallEstablished) return;
    const t = setTimeout(() => {
      if (hasEndedRef.current) return;
      console.log("[Call] No answer timeout reached, ending call");
      hasEndedRef.current = true;
      leave().catch(() => {});
      if (callId && effectiveParticipantIds.length) {
        apiEndCall({ call_id: callId, participant_ids: effectiveParticipantIds }).catch((err: any) =>
          console.warn("[Call] Failed to end via API:", err?.response?.data || err?.message || err)
        );
      }
      onEnd();
    }, 30000);
    return () => clearTimeout(t);
  }, [isInitiator, isCallEstablished, leave, callId, effectiveParticipantIds, onEnd]);

  const handleEnd = () => {
    if (hasEndedRef.current) return;
    hasEndedRef.current = true;
    if (isRecording) {
      const actionsAny = hmsActions as any;
      if (typeof actionsAny.stopRTMPAndRecording === "function") {
        actionsAny.stopRTMPAndRecording().catch(() => {});
      } else if (typeof actionsAny.stopRecording === "function") {
        actionsAny.stopRecording().catch(() => {});
      }
      sendRecordingEvent({
        kind: "recording-stopped",
        fromId: localId,
        fromName: currentUser?.name || localPeer?.name || "Participant",
      });
      setIsRecording(false);
      setRecordingStartedAt(null);
      setRecordingNowMs(Date.now());
    }
    leave().catch(() => {});
    if (callId && effectiveParticipantIds.length) {
      apiEndCall({ call_id: callId, participant_ids: effectiveParticipantIds }).catch((err: any) =>
        console.warn("[Call] Failed to end via API:", err?.response?.data || err?.message || err)
      );
    } else {
      console.warn("[Call] Skipping endCall API due to missing callId/participants", {
        callId,
        participantIds,
        callerId,
      });
    }
    onEnd();
  };

  const fmt = (s: number) => {
    const m = Math.floor(s / 60);
    return `${m.toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
  };
  const recordingElapsed = recordingStartedAt
    ? Math.max(0, Math.floor((recordingNowMs - recordingStartedAt) / 1000))
    : 0;

  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => setRecordingNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  const handleToggleRecording = async () => {
    if (!canRecord) {
      toast({
        title: "Permission denied",
        description: "Only call host/admin can start recording.",
        variant: "destructive",
      });
      return;
    }
    try {
      const actionsAny = hmsActions as any;
      if (!isRecording) {
        if (typeof actionsAny.startRTMPOrRecording === "function") {
          await actionsAny.startRTMPOrRecording({
            record: true,
            meeting_url: window.location.href,
          });
        } else if (typeof actionsAny.startRecording === "function") {
          await actionsAny.startRecording();
        } else {
          toast({
            title: "Recording not supported",
            description: "Recording API is unavailable for this role/SDK. Enable room recording in 100ms.",
            variant: "destructive",
          });
          return;
        }
        setIsRecording(true);
        setRecordingStartedAt(Date.now());
        setRecordingNowMs(Date.now());
        sendRecordingEvent({
          kind: "recording-started",
          fromId: localId,
          fromName: currentUser?.name || localPeer?.name || "Participant",
        });
        showRecordingNotice("Recording started");
        toast({ title: "Recording started" });
        return;
      }

      if (typeof actionsAny.stopRTMPAndRecording === "function") {
        await actionsAny.stopRTMPAndRecording();
      } else if (typeof actionsAny.stopRecording === "function") {
        await actionsAny.stopRecording();
      } else {
        toast({
          title: "Stop recording unavailable",
          description: "Unable to stop recording from this client.",
          variant: "destructive",
        });
        return;
      }
      setIsRecording(false);
      setRecordingStartedAt(null);
      setRecordingNowMs(Date.now());
      sendRecordingEvent({
        kind: "recording-stopped",
        fromId: localId,
        fromName: currentUser?.name || localPeer?.name || "Participant",
      });
      showRecordingNotice("Recording stopped");
      toast({ title: "Recording stopped" });
    } catch (err: any) {
      const message = String(err?.message || "");
      toast({
        title: "Recording failed",
        description:
          message.includes("meetingUrl") || message.includes("urls missing")
            ? "100ms recording is not configured for this room/role. Enable cloud recording in dashboard."
            : (err?.message || "Please try again"),
        variant: "destructive",
      });
    }
  };

  const showVideo = type === "video" && isConnected;
  const canToggleScreenShare = !screenShareVideoTrackId || amIScreenSharing;

  useEffect(() => {
    if (!pinnedPeerId) return;
    const stillExists = allPeers.some((p: any) => p?.id === pinnedPeerId);
    if (!stillExists) setPinnedPeerId(null);
  }, [allPeers, pinnedPeerId]);

  const normalizePoint = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    return {
      x: Math.min(1, Math.max(0, x)),
      y: Math.min(1, Math.max(0, y)),
    };
  }, []);

  const emitDraw = useCallback((x0: number, y0: number, x1: number, y1: number) => {
    const now = Date.now();
    if (now - lastSentAtRef.current < 22) return;
    lastSentAtRef.current = now;
    sendWhiteboardEvent({
      kind: "draw",
      fromId: localId,
      x0,
      y0,
      x1,
      y1,
      color: whiteboardColor,
      size: whiteboardBrush,
    });
  }, [localId, sendWhiteboardEvent, whiteboardColor, whiteboardBrush]);

  const handleBoardPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = normalizePoint(e);
    if (!p) return;
    drawingRef.current = true;
    lastPointRef.current = p;
    drawSegmentOnCanvas(p.x, p.y, p.x, p.y, whiteboardColor, whiteboardBrush);
    emitDraw(p.x, p.y, p.x, p.y);
  }, [drawSegmentOnCanvas, emitDraw, normalizePoint, whiteboardBrush, whiteboardColor]);

  const handleBoardPointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const p = normalizePoint(e);
    const prev = lastPointRef.current;
    if (!p || !prev) return;
    drawSegmentOnCanvas(prev.x, prev.y, p.x, p.y, whiteboardColor, whiteboardBrush);
    emitDraw(prev.x, prev.y, p.x, p.y);
    lastPointRef.current = p;
  }, [drawSegmentOnCanvas, emitDraw, normalizePoint, whiteboardBrush, whiteboardColor]);

  const handleBoardPointerUp = useCallback(() => {
    drawingRef.current = false;
    lastPointRef.current = null;
  }, []);

  const handleClearWhiteboard = useCallback(() => {
    clearCanvas();
    sendWhiteboardEvent({ kind: "clear", fromId: localId });
  }, [clearCanvas, localId, sendWhiteboardEvent]);

  // Drag handlers for PiP
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const el = pipRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: rect.left, origY: rect.top };
    el.setPointerCapture(e.pointerId);
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const { startX, startY, origX, origY } = dragRef.current;
    setPipPos({ x: origX + (e.clientX - startX), y: origY + (e.clientY - startY) });
  }, []);

  const handlePointerUp = useCallback(() => { dragRef.current = null; }, []);

  // ── PiP (minimized) mode ──
  if (pip) {
    return (
      <div
        ref={pipRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="fixed z-50 rounded-2xl shadow-2xl border border-border overflow-hidden bg-background flex flex-col cursor-grab active:cursor-grabbing touch-none select-none"
        style={{
          width: 160,
          height: type === "video" ? 200 : 72,
          ...(pipPos ? { left: pipPos.x, top: pipPos.y } : { bottom: 80, right: 12 }),
        }}
      >
        {showVideo && remotePeers[0]?.videoTrack && (
          <div className="relative flex-1" style={{ minHeight: 0 }}>
            <PeerVideo trackId={remotePeers[0].videoTrack} />
          </div>
        )}

        {!showVideo && (
          <div className="flex-1 flex items-center gap-2 px-3">
            <ChatAvatar name={name} size="sm" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium truncate text-foreground">{name}</p>
              <p className="text-[10px] text-muted-foreground">
                {isCallEstablished ? fmt(elapsed) : callStatus}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between px-2 py-1.5 bg-background/90 gap-1">
          <button
            onClick={toggleMute}
            className={cn(
              "h-7 w-7 rounded-full flex items-center justify-center",
              isMuted ? "bg-destructive/20 text-destructive" : "bg-muted text-foreground"
            )}
          >
            {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={onTogglePip}
            className="h-7 w-7 rounded-full bg-muted text-foreground flex items-center justify-center"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleEnd}
            className="h-7 w-7 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center"
          >
            <PhoneOff className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // ── Fullscreen mode ──
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#1f1f1f] text-white">
      {/* Explicit remote audio sinks to guarantee playback (especially for audio-only calls). */}
      <div className="hidden">
        {remotePeers
          .map((peer) => peer?.audioTrack)
          .filter((trackId): trackId is string => typeof trackId === "string" && trackId.length > 0)
          .map((trackId) => (
            <RemoteAudioTrack key={trackId} trackId={trackId} />
          ))}
      </div>
      <div className="pointer-events-none absolute left-4 right-4 top-4 z-20 flex items-center justify-between">
        <div className="rounded-lg bg-black/45 px-3 py-1.5 text-xs font-medium">
          {isCallEstablished ? fmt(elapsed) : callStatus}
        </div>
        <div className="flex items-center gap-2">
          {isRecording && (
            <div className="rounded-lg bg-red-600/85 px-3 py-1.5 text-xs font-semibold text-white">
              REC {fmt(recordingElapsed)}
            </div>
          )}
          <div className="rounded-lg bg-black/45 px-3 py-1.5 text-xs">
            {participantCount > 0 ? `${participantCount} participants` : "Joining..."}
          </div>
        </div>
      </div>
      {recordingNotice && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-lg bg-black/70 px-4 py-2 text-xs font-medium text-white">
          {recordingNotice}
        </div>
      )}

      {/* Video area */}
      {showVideo && (
        <div className="flex-1 relative bg-[#161616]" style={{ minHeight: 0 }}>
          {screenShareVideoTrackId ? (
            <div className="h-full p-3">
              <div className="flex h-full gap-3">
                <div className="w-[72%] min-w-0 overflow-hidden rounded-xl border border-white/10 bg-black">
                  <ScreenShareVideo trackId={screenShareVideoTrackId} />
                </div>
                <div className="w-[28%] min-w-[240px] overflow-hidden rounded-xl border border-white/10 bg-black/20 p-2">
                  <div className="grid h-full grid-cols-1 gap-2 overflow-y-auto pr-1">
                    {orderedPeers.map((peer: any) => (
                      <div key={peer.id} className="min-h-[120px]">
                        <ParticipantTile
                          peer={peer}
                          isLocal={peer.id === localPeer?.id}
                          isPinned={peer.id === pinnedPeerId}
                          onTogglePin={() =>
                            setPinnedPeerId((prev) => (prev === peer.id ? null : peer.id))
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          <div className={cn("p-3", screenShareVideoTrackId ? "hidden" : "h-full")}>
            <div
              className={cn(
                "grid h-full w-full gap-2",
                getGridClass(participantCount)
              )}
            >
              {orderedPeers.map((peer: any) => (
                <ParticipantTile
                  key={peer.id}
                  peer={peer}
                  isLocal={peer.id === localPeer?.id}
                  isPinned={peer.id === pinnedPeerId}
                  onTogglePin={() =>
                    setPinnedPeerId((prev) => (prev === peer.id ? null : peer.id))
                  }
                />
              ))}
            </div>
          </div>

          {screenShareVideoTrackId && (
            <div className="absolute top-4 right-4 rounded-full px-3 py-1 text-xs font-medium bg-black/50 text-white">
              Screen share: {screenSharingPeerName || "Participant"}
            </div>
          )}

          {showWhiteboard && (
            <div className="absolute inset-0 z-20 bg-background/90 backdrop-blur-[2px]">
              <div className="h-full w-full flex flex-col">
                <div className="px-4 py-2 border-b border-border flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PenLine className="h-4 w-4 text-primary" />
                    <span className="text-sm font-semibold text-foreground">Whiteboard</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={whiteboardColor}
                      onChange={(e) => setWhiteboardColor(e.target.value)}
                      className="h-8 w-8 rounded border border-border bg-transparent p-0.5"
                      title="Brush color"
                    />
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={whiteboardBrush}
                      onChange={(e) => setWhiteboardBrush(Number(e.target.value))}
                      className="w-28"
                      title="Brush size"
                    />
                    <button
                      onClick={handleClearWhiteboard}
                      className="h-9 px-3 rounded-md bg-muted text-foreground text-xs font-medium hover:bg-muted/80"
                      title="Clear board"
                    >
                      <Eraser className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setShowWhiteboard(false)}
                      className="h-9 px-3 rounded-md bg-destructive/15 text-destructive text-xs font-medium hover:bg-destructive/20"
                      title="Close whiteboard"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div ref={boardWrapRef} className="flex-1 relative">
                  <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
                    onPointerDown={handleBoardPointerDown}
                    onPointerMove={handleBoardPointerMove}
                    onPointerUp={handleBoardPointerUp}
                    onPointerLeave={handleBoardPointerUp}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Audio-only avatar view */}
      {!showVideo && (
        <div className="flex-1 flex flex-col items-center justify-center gap-5">
          <div className="grid w-full max-w-2xl grid-cols-3 gap-3 px-4">
            {orderedPeers.slice(0, 9).map((peer: any) => (
              <div key={peer.id} className="flex flex-col items-center gap-1 rounded-xl bg-black/25 py-3">
                <ChatAvatar name={peer?.name || "Participant"} size="md" />
                <p className="max-w-full truncate text-[11px] text-white/70">
                  {peer.id === localPeer?.id ? "You" : peer?.name || "Participant"}
                </p>
              </div>
            ))}
          </div>
          <h2 className="text-xl font-semibold">{name}</h2>
          <p className="text-sm text-white/70">
            {isCallEstablished ? fmt(elapsed) : callStatus}
          </p>
          <p className="text-[10px] text-white/50 uppercase tracking-widest">
            {isCallEstablished ? "connected" : "waiting for answer"}
          </p>
          {isRinging && (
            <div className="flex gap-1">
              <div className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "0ms" }} />
              <div className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "150ms" }} />
              <div className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          )}
        </div>
      )}

      {/* Controls bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-6 z-30 flex justify-center">
      <div className="pointer-events-auto flex items-center justify-center gap-3 rounded-2xl border border-white/15 bg-black/55 px-4 py-3 backdrop-blur-md">
        <button
          onClick={toggleMute}
          className={cn(
            "h-12 w-12 rounded-full flex items-center justify-center transition-colors",
            isMuted ? "bg-red-500/20 text-red-300" : "bg-white/15 text-white"
          )}
        >
          {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        {type === "video" && (
          <button
            onClick={toggleVideo}
            className={cn(
              "h-12 w-12 rounded-full flex items-center justify-center transition-colors",
              !isVideoOn ? "bg-red-500/20 text-red-300" : "bg-white/15 text-white"
            )}
          >
            {isVideoOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </button>
        )}

        {type === "video" && toggleScreenShare && (
          <button
            onClick={() => {
              if (!canToggleScreenShare) return;
              toggleScreenShare();
            }}
            disabled={!canToggleScreenShare}
            className={cn(
              "h-12 w-12 rounded-full flex items-center justify-center transition-colors",
              amIScreenSharing ? "bg-cyan-500/25 text-cyan-300" : "bg-white/15 text-white",
              !canToggleScreenShare && "opacity-50 cursor-not-allowed"
            )}
            title={
              !canToggleScreenShare
                ? "Another participant is sharing"
                : amIScreenSharing
                ? "Stop screen share"
                : "Start screen share"
            }
          >
            <MonitorUp className="h-5 w-5" />
          </button>
        )}

        {type === "video" && (
          <button
            onClick={() => setShowWhiteboard((v) => !v)}
            className={cn(
              "h-12 w-12 rounded-full flex items-center justify-center transition-colors",
              showWhiteboard ? "bg-cyan-500/25 text-cyan-300" : "bg-white/15 text-white"
            )}
            title={showWhiteboard ? "Close whiteboard" : "Open whiteboard"}
          >
            <PenLine className="h-5 w-5" />
          </button>
        )}

        {canRecord && (
          <button
            onClick={handleToggleRecording}
            className={cn(
              "h-12 w-12 rounded-full flex items-center justify-center transition-colors",
              isRecording ? "bg-red-500/25 text-red-300" : "bg-white/15 text-white"
            )}
            title={isRecording ? "Stop recording" : "Start recording"}
          >
            <Radio className="h-5 w-5" />
          </button>
        )}

        {onAddParticipants && (
          <button
            onClick={onAddParticipants}
            className="h-12 w-12 rounded-full bg-white/15 text-white flex items-center justify-center transition-colors hover:bg-white/25"
            title="Add participants"
          >
            <UserPlus className="h-5 w-5" />
          </button>
        )}

        {onTogglePip && (
          <button
            onClick={onTogglePip}
            className="h-12 w-12 rounded-full bg-white/15 text-white flex items-center justify-center transition-colors"
          >
            <Minimize2 className="h-5 w-5" />
          </button>
        )}

        <button
          onClick={() => {
            const next = !speakerOn;
            setSpeakerOn(next);
            if (next) {
              unblockAudio().catch(() => {});
              resetError();
            }
          }}
          className={cn(
            "h-12 w-12 rounded-full flex items-center justify-center transition-colors",
            speakerOn ? "bg-cyan-500/25 text-cyan-300" : "bg-white/15 text-white"
          )}
        >
          <Volume2 className="h-5 w-5" />
        </button>

        <button
          onClick={handleEnd}
          className="h-12 w-12 rounded-full bg-red-600 text-white flex items-center justify-center hover:opacity-90 transition-all"
        >
          <PhoneOff className="h-5 w-5" />
        </button>
      </div>
      </div>
      {autoplayError && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 rounded-xl border border-white/15 bg-black/70 px-4 py-3 shadow-lg backdrop-blur-md flex items-center gap-3">
          <p className="text-xs text-white max-w-[220px]">Audio is blocked by browser. Tap enable to hear the other side.</p>
          <button
            onClick={() => {
              unblockAudio().catch(() => {});
              resetError();
              setSpeakerOn(true);
            }}
            className="px-3 py-1.5 rounded-md bg-cyan-500 text-black text-xs font-semibold"
          >
            Enable Audio
          </button>
        </div>
      )}
    </div>
  );
}
