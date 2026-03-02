import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Phone, Video, MoreVertical, ArrowLeft, Users, FolderKanban, ChevronDown, Info, BellOff, Trash2, UserRound, X } from "lucide-react";
import { Chat, Message, Poll, Project, CallRecord, User } from "@/types/chat";
import { PollOptionInput } from "./CreatePollDialog";
import { ChatAvatar } from "./Avatar";
import { MessageBubble } from "./MessageBubble";
import { MessageInput } from "./MessageInput";
import { CallScreen } from "./CallScreen";
import { AddCallParticipantsDialog } from "./AddCallParticipantsDialog";
import { IncomingCallNotification } from "./IncomingCallNotification";
import { ImagePreview } from "./ImagePreview";
import { GroupInfoPanel } from "./GroupInfoPanel";
import { CreatePollDialog } from "./CreatePollDialog";
import { ProjectBoard } from "./ProjectBoard";
import { useChatChannel } from "@/hooks/use-chat-channel";
import { useCallChannel } from "@/hooks/use-call-channel";
import { useUserChannel } from "@/hooks/use-user-channel";
import { sendMessage as apiSendMessage, updateMessage as apiUpdateMessage, voteChatPoll as apiVoteChatPoll, startCall, endCall, acceptCall, fetchMessages as apiFetchMessages, markAsRead, sendTypingEvent, generateMessageUploadUrl, fetchAllUsers, addParticipant } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import { usePresenceStore } from "@/stores/presenceStore";
import { useNotificationSound } from "@/hooks/use-notification-sound";
import { useToast } from "@/hooks/use-toast";

interface ChatViewProps {
  chat: Chat;
  onBack: () => void;
  onCallEnded?: (record: CallRecord) => void;
  pendingAcceptedCall?: { type: "audio" | "video"; callId?: string; callerId?: string; participantIds?: string[]; authToken?: string } | null;
  onPendingCallConsumed?: () => void;
}

type OngoingCallState = {
  type: "audio" | "video";
  from: string;
  roomName?: string;
  callerId?: string;
  callId?: string;
  conversationId: string;
  updatedAt: number;
};

function normalizeIncomingMessageType(type: unknown): Message["type"] {
  if (type === "file" || type === "document") return "document";
  if (type === "image" || type === "video" || type === "audio" || type === "poll" || type === "text") return type;
  return "text";
}

const POLL_TEXT_PREFIX = "[[DOZI_POLL]]:";

function encodePollToBody(poll: Poll): string {
  return `${POLL_TEXT_PREFIX}${JSON.stringify(poll)}`;
}

function decodePollFromBody(body: unknown): Poll | null {
  if (typeof body !== "string") return null;
  if (!body.startsWith(POLL_TEXT_PREFIX)) return null;
  const raw = body.slice(POLL_TEXT_PREFIX.length);
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || typeof parsed.question !== "string" || !Array.isArray(parsed.options)) {
      return null;
    }
    const options = parsed.options
      .map((opt: any, i: number) => ({
        id: opt?.id?.toString?.() || `opt-${i}`,
        text: typeof opt?.text === "string" ? opt.text : "",
        imageUrl: typeof opt?.imageUrl === "string" ? opt.imageUrl : undefined,
        votes: Array.isArray(opt?.votes) ? opt.votes.map((v: any) => String(v)) : [],
      }))
      .filter((opt: any) => typeof opt.text === "string");
    return {
      question: parsed.question,
      options,
      allowMultiple: Boolean(parsed.allowMultiple),
    };
  } catch {
    return null;
  }
}

function inferIncomingMessageType(raw: any): Message["type"] {
  const decodedPoll = decodePollFromBody(raw?.body ?? raw?.text);
  if (decodedPoll) return "poll";
  if (raw?.type != null) return normalizeIncomingMessageType(raw.type);
  const media0 = raw?.media?.[0];
  if (!media0) return "text";

  const fileType = String(media0?.file_type ?? "").toLowerCase();
  const fileUrl = String(media0?.file_url ?? "").toLowerCase();
  if (fileType.startsWith("image/")) return "image";
  if (fileType.startsWith("video/")) return "video";
  if (fileType.startsWith("audio/")) return "audio";
  if (/\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/.test(fileUrl)) return "image";
  if (/\.(mp4|webm|ogg|mov|m4v)(\?|$)/.test(fileUrl)) return "video";
  if (/\.(mp3|wav|ogg|m4a|aac)(\?|$)/.test(fileUrl)) return "audio";
  return "document";
}

function formatFileSize(size: unknown): string | undefined {
  const n = typeof size === "string" ? Number(size) : typeof size === "number" ? size : NaN;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function fileNameFromUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const clean = url.split("?")[0];
  const last = clean.split("/").pop();
  return last || undefined;
}

function getPreferredFileName(raw: any, media0?: any, mediaUrl?: string): string | undefined {
  const isLikelyStorageHash = (value: unknown): value is string => {
    if (typeof value !== "string") return false;
    const v = value.trim();
    // Long alphanumeric token without separators, commonly used as stored file_name.
    return /^[A-Za-z0-9]{20,}$/.test(v);
  };

  const candidates = [
    raw?.original_file_name,
    raw?.originalFileName,
    raw?.client_file_name,
    raw?.clientFileName,
    raw?.name,
    raw?.title,
    raw?.file_name,
    raw?.fileName,
    media0?.original_file_name,
    media0?.originalFileName,
    media0?.client_file_name,
    media0?.clientFileName,
    media0?.name,
    media0?.file_name,
    media0?.name,
    media0?.filename,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim().length > 0 && !isLikelyStorageHash(candidate)) {
      return candidate.trim();
    }
  }

  if (typeof raw?.body === "string" && raw.body.trim().length > 0 && !isLikelyStorageHash(raw.body)) {
    return raw.body.trim();
  }

  if (typeof media0?.name === "string" && media0.name.trim().length > 0) {
    return media0.name.trim();
  }

  if (typeof raw?.name === "string" && raw.name.trim().length > 0) {
    return raw.name.trim();
  }

  return fileNameFromUrl(mediaUrl);
}

function uploadFileToPresignedUrl(
  uploadUrl: string,
  file: File,
  uploadHeaders: Record<string, string> = {},
  onProgress?: (pct: number) => void
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);

    // Browsers forbid setting some headers (e.g. Host). Skip unsafe ones.
    const forbiddenHeaders = new Set([
      "host",
      "origin",
      "referer",
      "content-length",
      "connection",
      "cookie",
      "date",
    ]);

    Object.entries(uploadHeaders).forEach(([key, value]) => {
      if (typeof value === "string" && value.length > 0) {
        const normalized = key.toLowerCase();
        if (!forbiddenHeaders.has(normalized)) {
          xhr.setRequestHeader(key, value);
        }
      }
    });
    if (!uploadHeaders["Content-Type"] && file.type) {
      xhr.setRequestHeader("Content-Type", file.type);
    }

    xhr.upload.onprogress = (event) => {
      if (!onProgress || !event.lengthComputable || !event.total) return;
      const pct = Math.max(0, Math.min(100, Math.round((event.loaded * 100) / event.total)));
      onProgress(pct);
    };

    xhr.onerror = () => reject(new Error("Network error during S3 upload"));
    xhr.onabort = () => reject(new Error("Upload aborted"));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`S3 upload failed with status ${xhr.status}`));
      }
    };

    xhr.send(file);
  });
}

function getMessageDate(msg: Message): Date | null {
  if (!msg.createdAt) return null;
  const d = new Date(msg.createdAt);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function getDateKey(msg: Message): string {
  const d = getMessageDate(msg);
  if (!d) return "unknown";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDateLabel(msg: Message): string {
  const d = getMessageDate(msg);
  if (!d) return "Earlier";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (target.getTime() === today.getTime()) return "Today";
  if (target.getTime() === yesterday.getTime()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

function isMessageEdited(raw: any): boolean {
  if (raw?.is_edited === true || raw?.edited === true || raw?.isEdited === true) return true;
  const createdAt = raw?.created_at ?? raw?.createdAt;
  const updatedAt = raw?.updated_at ?? raw?.updatedAt;
  if (!createdAt || !updatedAt) return false;
  const createdMs = new Date(createdAt).getTime();
  const updatedMs = new Date(updatedAt).getTime();
  if (!Number.isFinite(createdMs) || !Number.isFinite(updatedMs)) return String(updatedAt) !== String(createdAt);
  return updatedMs > createdMs;
}

function mapReplyTo(raw: any): Message["replyTo"] | undefined {
  const reply = raw?.reply_to_message ?? raw?.replyToMessage ?? raw?.reply_to ?? raw?.replyTo;
  if (!reply || typeof reply !== "object") return undefined;

  const id = reply?.id?.toString?.();
  if (!id) return undefined;

  return {
    id,
    senderId:
      reply?.sender?.id?.toString?.() ??
      reply?.sender_id?.toString?.() ??
      reply?.senderId?.toString?.() ??
      "unknown",
    text: reply?.body ?? reply?.text ?? "",
    type: reply?.type ?? "text",
  };
}

export function ChatView({ chat, onBack, onCallEnded, pendingAcceptedCall, onPendingCallConsumed }: ChatViewProps) {
  const currentUserId = useAuthStore((s) => s.user?.id);
  const playNotification = useNotificationSound();
  const { toast } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [callType, setCallType] = useState<"audio" | "video" | null>(null);
  const [callPip, setCallPip] = useState(false);
  const [callStartTime, setCallStartTime] = useState<number | null>(null);
  const [callIsInitiator, setCallIsInitiator] = useState(false);
  const [callAuthToken, setCallAuthToken] = useState<string | undefined>(undefined);
  const [callId, setCallId] = useState<string | undefined>(undefined);
  const [callCallerId, setCallCallerId] = useState<string | undefined>(undefined);
  const [callParticipantIds, setCallParticipantIds] = useState<string[]>([]);
  const [incomingCall, setIncomingCall] = useState<{ type: "audio" | "video"; from: string; roomName?: string; callerId?: string; callId?: string } | null>(null);
  const [ongoingCall, setOngoingCall] = useState<OngoingCallState | null>(null);
  const [typingUsers, setTypingUsers] = useState<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [showPollDialog, setShowPollDialog] = useState(false);
  const [showProjectBoard, setShowProjectBoard] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showContactInfo, setShowContactInfo] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showAddParticipantsDialog, setShowAddParticipantsDialog] = useState(false);
  const [addParticipantsLoading, setAddParticipantsLoading] = useState(false);
  const [addParticipantsSubmitting, setAddParticipantsSubmitting] = useState(false);
  const [addParticipantsUsers, setAddParticipantsUsers] = useState<Array<{ id: string; name: string; avatar?: string }>>([]);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const ongoingCallStorageKey = `dozi:ongoing-call:${chat.id}`;
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const didInitialScrollRef = useRef(false);
  const isServerMessageId = useCallback((id: string) => /^\d+$/.test(id), []);
  const saveOngoingCall = useCallback((data: OngoingCallState) => {
    setOngoingCall(data);
    try {
      localStorage.setItem(ongoingCallStorageKey, JSON.stringify(data));
    } catch {}
  }, [ongoingCallStorageKey]);
  const clearOngoingCall = useCallback(() => {
    setOngoingCall(null);
    try {
      localStorage.removeItem(ongoingCallStorageKey);
    } catch {}
  }, [ongoingCallStorageKey]);

  useEffect(() => {
    if (!showHeaderMenu) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (headerMenuRef.current && target && !headerMenuRef.current.contains(target)) {
        setShowHeaderMenu(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [showHeaderMenu]);

  const handleHeaderMenuAction = (action: "group-info" | "view-contact" | "mute" | "clear") => {
    setShowHeaderMenu(false);

    if (action === "group-info") {
      setShowGroupInfo(true);
      return;
    }

    if (action === "view-contact") {
      setShowContactInfo(true);
      return;
    }

    if (action === "mute") {
      toast({
        title: "Mute notifications",
        description: "Mute options will be available here.",
      });
      return;
    }

    setMessages([]);
    toast({
      title: "Chat cleared",
      description: "Messages were cleared on this device.",
    });
  };
  const appendIncomingMessage = useCallback((raw: any) => {
    const isMine = raw.is_me || raw.sender_id?.toString() === currentUserId?.toString();
    if (isMine) return;
    const media0 = raw.media?.[0];
    const decodedPoll = decodePollFromBody(raw?.body ?? raw?.text);
    const normalizedType = inferIncomingMessageType(raw);
    const mediaUrl = media0?.file_url;

    const mapped: Message = {
      id: raw.id?.toString() ?? `msg-${Date.now()}`,
      chatId: chat.id,
      senderId: raw.sender?.id?.toString() ?? raw.sender_id?.toString() ?? "unknown",
      text: decodedPoll ? `📊 ${decodedPoll.question}` : (raw.body ?? raw.text ?? ""),
      createdAt: raw.created_at ?? new Date().toISOString(),
      updatedAt: raw.updated_at ?? undefined,
      timestamp: raw.created_at
        ? new Date(raw.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      edited:
        isMessageEdited(raw),
      status: "delivered",
      type: normalizedType,
      imageUrl: normalizedType === "image" ? (mediaUrl ?? raw.imageUrl) : raw.imageUrl,
      videoUrl: normalizedType === "video" ? (mediaUrl ?? raw.videoUrl) : raw.videoUrl,
      fileUrl: normalizedType === "document" ? (mediaUrl ?? raw.file_url) : undefined,
      audioUrl: normalizedType === "audio" ? (mediaUrl ?? raw.audioUrl) : raw.audioUrl,
      audioDuration: normalizedType === "audio"
        ? Number(raw.audioDuration ?? raw.audio_duration ?? 0) || undefined
        : raw.audioDuration,
      fileName: getPreferredFileName(raw, media0, mediaUrl),
      fileSize: raw.fileSize ?? raw.file_size ?? formatFileSize(media0?.file_size),
      replyTo: mapReplyTo(raw),
      poll: decodedPoll || undefined,
    };

    let wasAdded = false;
    setMessages((prev) => {
      if (prev.some((m) => m.id === mapped.id)) return prev;
      wasAdded = true;
      return [...prev, mapped];
    });

    if (wasAdded) {
      playNotification();
    }

    if (wasAdded && isServerMessageId(mapped.id)) {
      markAsRead(mapped.id).catch(() => {});
    }
  }, [chat.id, currentUserId, isServerMessageId, playNotification]);

  // Auto-accept a call that was accepted from the global notification
  useEffect(() => {
    if (pendingAcceptedCall && !callType) {
      console.log("[Call] Auto-accepting pending call:", pendingAcceptedCall.type);
      setCallType(pendingAcceptedCall.type);
      setCallIsInitiator(false);
      setCallStartTime(Date.now());
      setCallAuthToken(pendingAcceptedCall.authToken);
      setCallId(pendingAcceptedCall.callId || chat.id);
      setCallCallerId(pendingAcceptedCall.callerId);
      setCallParticipantIds(pendingAcceptedCall.participantIds || []);
      onPendingCallConsumed?.();
    }
  }, [pendingAcceptedCall, callType, onPendingCallConsumed, chat.id]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(ongoingCallStorageKey);
      if (!raw) {
        setOngoingCall(null);
        return;
      }
      const parsed = JSON.parse(raw) as OngoingCallState;
      if (!parsed || parsed.conversationId !== chat.id) {
        setOngoingCall(null);
        return;
      }
      // TTL safeguard: stale markers auto-expire after 2 hours.
      if (!parsed.updatedAt || Date.now() - parsed.updatedAt > 2 * 60 * 60 * 1000) {
        localStorage.removeItem(ongoingCallStorageKey);
        setOngoingCall(null);
        return;
      }
      setOngoingCall(parsed);
    } catch {
      setOngoingCall(null);
    }
  }, [chat.id, ongoingCallStorageKey]);

  // Fetch messages from API and map to frontend Message shape
  useEffect(() => {
    apiFetchMessages(chat.id)
      .then((data) => {
        console.log("[ChatView] Raw messages response:", data);
        const arr = Array.isArray(data) ? data : (data as any)?.data ?? [];
        const mapped: Message[] = arr.map((m: any) => {
          const decodedPoll = decodePollFromBody(m?.body ?? m?.text);
          const normalizedType = inferIncomingMessageType(m);
          return ({
          // Backend uses `file` for attachments; UI renders `document`.
          id: m.id?.toString(),
          chatId: chat.id,
          senderId: m.is_me ? (currentUserId?.toString() || "me") : (m.sender?.id?.toString() ?? m.sender_id?.toString() ?? "unknown"),
          text: decodedPoll ? `📊 ${decodedPoll.question}` : (m.body ?? m.text ?? ""),
          createdAt: m.created_at ?? undefined,
          updatedAt: m.updated_at ?? undefined,
          timestamp: m.created_at
            ? new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            : m.timestamp ?? "",
          edited:
            isMessageEdited(m),
          status: m.status ?? "delivered",
          type: normalizedType,
          imageUrl: normalizedType === "image" ? (m.media?.[0]?.file_url ?? m.imageUrl) : m.imageUrl,
          videoUrl: normalizedType === "video" ? (m.media?.[0]?.file_url ?? m.videoUrl) : m.videoUrl,
          fileUrl: normalizedType === "document" ? (m.media?.[0]?.file_url ?? m.file_url) : undefined,
          audioUrl: normalizedType === "audio" ? (m.media?.[0]?.file_url ?? m.audioUrl) : m.audioUrl,
          audioDuration: normalizedType === "audio"
            ? Number(m.audioDuration ?? m.audio_duration ?? 0) || undefined
            : m.audioDuration,
          fileName: getPreferredFileName(m, m.media?.[0], m.media?.[0]?.file_url),
          fileSize: m.fileSize ?? m.file_size ?? formatFileSize(m.media?.[0]?.file_size),
          replyTo: mapReplyTo(m),
          poll: decodedPoll || undefined,
        })});
        mapped.sort((a, b) => {
          const da = getMessageDate(a)?.getTime() ?? 0;
          const db = getMessageDate(b)?.getTime() ?? 0;
          return da - db;
        });
        setMessages(mapped);
        const lastIncoming = [...mapped].reverse().find((m) => m.senderId !== currentUserId && m.senderId !== "me");
        if (lastIncoming && isServerMessageId(lastIncoming.id)) {
          markAsRead(lastIncoming.id).catch(() => {});
        }
      })
      .catch((err) => console.warn("[ChatView] Failed to fetch messages:", err));
  }, [chat.id, currentUserId, isServerMessageId]);

  const participants = chat.participantDetails || [];
  const participantsAsUsers: User[] = participants.map((p) => ({
    ...p,
    avatar: p.avatar || "",
    status: p.status || "",
    online: p.online ?? false,
  }));
  const participantNames: Record<string, string> = {};
  participants.forEach((p) => {
  participantNames[p.id?.toString()] = p.name;
});


const normalizedCurrentUserId = currentUserId?.toString();
const currentConversationParticipantIds = useMemo(
  () =>
    new Set(
      (chat.participants || [])
        .map((id) => id?.toString())
        .filter((id): id is string => Boolean(id) && id !== "me")
    ),
  [chat.participants]
);
const effectiveCallParticipantIds = useMemo(() => {
  const normalized = (callParticipantIds || [])
    .map((id) => id?.toString())
    .filter((id): id is string => Boolean(id) && id !== "me" && id !== normalizedCurrentUserId);

  if (normalized.length > 0) return normalized;
  if (callCallerId && callCallerId !== normalizedCurrentUserId) return [callCallerId.toString()];

  return chat.participants.filter(
    (id) => id !== "me" && id !== normalizedCurrentUserId
  );
}, [callParticipantIds, callCallerId, chat.participants, normalizedCurrentUserId]);

const otherUser =
  chat.type === "private"
    ? participantsAsUsers.find(
        (u) => u.id?.toString() !== normalizedCurrentUserId
      )
    : null;


  const otherUserOnline = usePresenceStore((s) => otherUser ? s.onlineUsers.has(otherUser.id) : false);
  const storeLastSeen = usePresenceStore((s) => otherUser ? s.lastSeen[otherUser.id] : undefined);
const name =
  chat.type === "group"
    ? chat.groupName || chat.name || chat.title || "Group"
    : otherUser?.name ||
      participantsAsUsers.find(
        (u) => u.id?.toString() !== normalizedCurrentUserId
      )?.name ||
      "Unknown";

  const subtitle =
    chat.type === "group"
      ? `${chat.participants.length} members`
      : otherUserOnline
      ? "online"
      : storeLastSeen || otherUser?.lastSeen || "offline";

  // ─── Call management ───

  const handleStartCall = async (type: "audio" | "video") => {
    console.log("[Call] Starting", type, "call for conversation:", chat.id);
    setCallType(type);
    setCallIsInitiator(true);
    setCallStartTime(Date.now());
    try {
      console.log("[Call] Sending startCall API request...");
      const otherParticipants = chat.participants.filter((p) => p !== currentUserId?.toString() && p !== "me");
      console.log("[Call] Participant IDs:", otherParticipants);
      const res = await startCall({ conversation_id: chat.id, type, participant_ids: otherParticipants });
      console.log("[Call] ✅ startCall API response:", JSON.stringify(res));
      setCallParticipantIds(otherParticipants);
      setCallId(res?.call_id?.toString?.() ?? chat.id);
      // Backend should return auth_token for 100ms
      const token = res?.auth_token || res?.data?.auth_token;
      if (token) {
        setCallAuthToken(token);
      }
      saveOngoingCall({
        type,
        from: normalizedCurrentUserId || "me",
        roomName: res?.call_id?.toString?.() ?? chat.id,
        callerId: normalizedCurrentUserId || "me",
        callId: res?.call_id?.toString?.() ?? chat.id,
        conversationId: chat.id,
        updatedAt: Date.now(),
      });
    } catch (err: any) {
      console.error("[Call] ❌ startCall API failed:", {
        message: err?.message,
        status: err?.response?.status,
        statusText: err?.response?.statusText,
        data: err?.response?.data,
        code: err?.code,
      });
      // Revert local UI state if backend failed to start the call.
      setCallType(null);
      setCallStartTime(null);
      setCallIsInitiator(false);
      setCallAuthToken(undefined);
      setCallId(undefined);
      setCallCallerId(undefined);
      setCallParticipantIds([]);
    }
  };

  const openAddParticipantsDialog = async () => {
    if (!callType) return;
    setShowAddParticipantsDialog(true);
    setAddParticipantsLoading(true);
    try {
      const data = await fetchAllUsers();
      const list = Array.isArray(data) ? data : data?.users ?? data?.data ?? [];
      const mapped = list
        .map((u: any) => ({
          id: u?.id?.toString?.(),
          name: u?.name || "Unknown",
          avatar: u?.avatar || undefined,
        }))
        .filter((u: { id?: string; name: string; avatar?: string }): u is { id: string; name: string; avatar?: string } => Boolean(u.id))
        .filter((u) => u.id !== normalizedCurrentUserId);

      setAddParticipantsUsers(mapped);
    } catch (err) {
      console.warn("[Call] Failed to load users for add participants:", err);
      toast({
        title: "Could not load users",
        variant: "destructive",
      });
      setShowAddParticipantsDialog(false);
    } finally {
      setAddParticipantsLoading(false);
    }
  };

  const handleAddParticipants = async (userIds: string[]) => {
    if (!callType) return;
    const uniqueIds = Array.from(
      new Set(
        userIds
          .map((id) => id?.toString())
          .filter((id): id is string => Boolean(id) && id !== "me" && id !== normalizedCurrentUserId)
      )
    );
    if (uniqueIds.length === 0) return;

    setAddParticipantsSubmitting(true);
    try {
      if (chat.type === "group") {
        for (const userId of uniqueIds) {
          if (!currentConversationParticipantIds.has(userId)) {
            await addParticipant(chat.id, userId);
          }
        }
      }

      await startCall({
        conversation_id: chat.id,
        type: callType,
        participant_ids: uniqueIds,
      });

      setCallParticipantIds((prev) => Array.from(new Set([...prev, ...uniqueIds])));
      setShowAddParticipantsDialog(false);
      toast({
        title: "Participants invited",
        description: `${uniqueIds.length} ${uniqueIds.length === 1 ? "person has" : "people have"} been invited to this call.`,
      });
    } catch (err: any) {
      console.warn("[Call] Failed to add participants to ongoing call:", err);
      toast({
        title: "Failed to invite participants",
        description: err?.response?.data?.message || err?.message || "Please try again",
        variant: "destructive",
      });
    } finally {
      setAddParticipantsSubmitting(false);
    }
  };

  const handleAcceptIncoming = async () => {
    if (!incomingCall) return;
    console.log("[Call] Accepting incoming", incomingCall.type, "call from:", incomingCall.from);
    const acceptCallId = (incomingCall.callId || incomingCall.roomName || chat.id).toString();
    const acceptCallerId = (incomingCall.callerId || incomingCall.from || "").toString();

    try {
      let token: string | undefined;
      if (acceptCallId && acceptCallerId) {
        const res = await acceptCall({ call_id: acceptCallId, caller_id: acceptCallerId });
        token = res?.auth_token || res?.data?.auth_token;
      }

      setCallType(incomingCall.type);
      setCallIsInitiator(false);
      setCallStartTime(Date.now());
      setCallId(acceptCallId);
      setCallCallerId(acceptCallerId);
      setCallParticipantIds(acceptCallerId ? [acceptCallerId] : []);
      setCallAuthToken(token);
      saveOngoingCall({
        type: incomingCall.type,
        from: acceptCallerId,
        roomName: acceptCallId,
        callerId: acceptCallerId,
        callId: acceptCallId,
        conversationId: chat.id,
        updatedAt: Date.now(),
      });
      setIncomingCall(null);
    } catch (err) {
      console.warn("[Call] Failed to accept:", err);
    }
  };

  const handleRejectIncoming = async () => {
    if (incomingCall) {
      try {
        const rejectCallId = (incomingCall.callId || incomingCall.roomName || "").toString();
        const rejectParticipant = (incomingCall.callerId || incomingCall.from || "").toString();
        if (rejectCallId && rejectParticipant) {
          await endCall({ call_id: rejectCallId, participant_ids: [rejectParticipant] });
        }
      } catch (err) {
        console.warn("[Call] Failed to reject:", err);
      }
    }
    setIncomingCall(null);
    clearOngoingCall();
  };

  const handleJoinOngoingCall = async () => {
    if (!ongoingCall) return;
    const joinCallId = (ongoingCall.callId || ongoingCall.roomName || chat.id).toString();
    const joinCallerId = (ongoingCall.callerId || ongoingCall.from || "").toString();
    try {
      let token: string | undefined;
      if (joinCallId && joinCallerId) {
        const res = await acceptCall({ call_id: joinCallId, caller_id: joinCallerId });
        token = res?.auth_token || res?.data?.auth_token;
      }
      setCallType(ongoingCall.type);
      setCallIsInitiator(false);
      setCallStartTime(Date.now());
      setCallId(joinCallId);
      setCallCallerId(joinCallerId);
      setCallParticipantIds(joinCallerId ? [joinCallerId] : []);
      setCallAuthToken(token);
      saveOngoingCall({ ...ongoingCall, updatedAt: Date.now() });
      setIncomingCall(null);
    } catch (err: any) {
      console.warn("[Call] Failed to join ongoing call:", err);
      toast({
        title: "Unable to join call",
        description: err?.response?.data?.message || err?.message || "Call may have ended.",
        variant: "destructive",
      });
    }
  };

  const handleCallEnd = useCallback(() => {
    console.log("[Call] Ending call. Duration:", callStartTime ? Math.floor((Date.now() - callStartTime) / 1000) + "s" : "N/A", "Initiator:", callIsInitiator);
    const duration = callStartTime ? Math.floor((Date.now() - callStartTime) / 1000) : 0;
    const otherUserId = otherUser?.id || chat.participants.find((p) => p !== currentUserId && p !== "me") || "unknown";
    onCallEnded?.({
      id: `call-${Date.now()}`,
      contactId: otherUserId,
      type: callType!,
      direction: callIsInitiator ? "outgoing" : "incoming",
      duration,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      date: "Today",
    });
    setCallType(null);
    setCallPip(false);
    setCallStartTime(null);
    setCallIsInitiator(false);
    setCallAuthToken(undefined);
    setCallId(undefined);
    setCallCallerId(undefined);
    setCallParticipantIds([]);
    clearOngoingCall();
    setShowAddParticipantsDialog(false);
    setAddParticipantsSubmitting(false);
    setAddParticipantsLoading(false);
  }, [callStartTime, callIsInitiator, callType, otherUser?.id, chat.participants, currentUserId, onCallEnded, clearOngoingCall]);

  // ─── Pusher: Chat channel ───
  useChatChannel({
    chatId: chat.id,
    onNewMessage: appendIncomingMessage,
    onTyping: useCallback((userId: string, isTyping: boolean = true) => {
      if (userId === "me" || userId === currentUserId?.toString()) return;
      setTypingUsers((prev) => {
        const next = new Map(prev);
        const existing = next.get(userId);
        if (existing) clearTimeout(existing);
        if (!isTyping) {
          next.delete(userId);
          return next;
        }
        next.set(userId, setTimeout(() => {
          setTypingUsers((p) => { const n = new Map(p); n.delete(userId); return n; });
        }, 3000));
        return next;
      });
    }, [currentUserId]),
    onMessageRead: useCallback((data: { messageId: string; userId: string }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === data.messageId ? { ...msg, status: "read" as const } : msg
        )
      );
    }, []),
  });

  // Fallback for backends broadcasting MessageSent on user.{id}
  useUserChannel({
    onNewMessage: useCallback((raw: any) => {
      const conversationId = raw?.conversation_id?.toString?.()
        ?? raw?.conversation?.id?.toString?.()
        ?? raw?.chatId?.toString?.();
      if (!conversationId || conversationId !== chat.id) return;
      appendIncomingMessage(raw);
    }, [chat.id, appendIncomingMessage]),
    onMessageUpdated: useCallback((raw: any) => {
      const conversationId = raw?.conversation_id?.toString?.()
        ?? raw?.conversation?.id?.toString?.()
        ?? raw?.chatId?.toString?.();
      if (!conversationId || conversationId !== chat.id) return;
      const updatedId = raw?.id?.toString?.();
      if (!updatedId) return;
      const decodedPoll = decodePollFromBody(raw?.body ?? raw?.text);
      const normalizedType = inferIncomingMessageType(raw);

      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== updatedId) return msg;
          const updatedBody = decodedPoll
            ? `📊 ${decodedPoll.question}`
            : (raw?.body ?? raw?.text ?? msg.text);
          const updatedAt = raw?.updated_at ?? new Date().toISOString();
          return {
            ...msg,
            text: updatedBody,
            type: normalizedType || msg.type,
            poll: decodedPoll ?? msg.poll,
            updatedAt,
            edited: true,
          };
        })
      );
    }, [chat.id]),
  });

  // ─── Pusher: Call channel ───
  useCallChannel({
    chatId: chat.id,
    onIncomingCall: useCallback((data: { type: "audio" | "video"; from: string; roomName: string }) => {
      console.log("[Call] Incoming call event on call channel:", data, "Already in call:", !!callType);
      saveOngoingCall({
        type: data.type,
        from: data.from,
        roomName: data.roomName,
        callerId: data.from,
        callId: data.roomName || chat.id,
        conversationId: chat.id,
        updatedAt: Date.now(),
      });
      if (!callType) {
        setIncomingCall({
          ...data,
          callerId: data.from,
          callId: data.roomName || chat.id,
        });
      }
    }, [callType, chat.id, saveOngoingCall]),
    onSignal: undefined,
    onCallEnded: useCallback(() => {
      console.log("[Call] Remote peer ended call via call channel");
      if (callType) {
        handleCallEnd();
      }
      clearOngoingCall();
      setIncomingCall(null);
    }, [callType, handleCallEnd, clearOngoingCall]),
    onCallRejected: useCallback(() => {
      console.log("[Call] Remote peer rejected call via call channel");
      if (callType) {
        handleCallEnd();
      }
      clearOngoingCall();
    }, [callType, handleCallEnd, clearOngoingCall]),
    onCallAccepted: useCallback(() => {
      console.log("[Call] Remote peer accepted call");
    }, []),
  });

  // Mark incoming messages as read
  const markUnreadAsRead = useCallback((msgs: Message[]) => {
    const unread = msgs.filter(
      (m) =>
        m.senderId !== "me" &&
        m.senderId !== currentUserId?.toString() &&
        m.status !== "read" &&
        isServerMessageId(m.id)
    );
    unread.forEach((m) => {
      markAsRead(m.id).catch((err) => console.warn("[ReadReceipt] Failed:", err));
    });
    if (unread.length > 0) {
      setMessages((prev) =>
        prev.map((msg) =>
          unread.some((u) => u.id === msg.id) ? { ...msg, status: "read" as const } : msg
        )
      );
    }
  }, [currentUserId, isServerMessageId]);

  useEffect(() => {
    markUnreadAsRead(messages);
  }, [messages.length, markUnreadAsRead]);

  const checkNearBottom = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return true;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    return distanceFromBottom < 120;
  }, []);

  const scrollToLatest = useCallback((behavior: ScrollBehavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  useEffect(() => {
    didInitialScrollRef.current = false;
    isNearBottomRef.current = true;
    setShowScrollToLatest(false);
    setEditingMessage(null);
  }, [chat.id]);

  useEffect(() => {
    if (!messages.length) return;

    if (!didInitialScrollRef.current) {
      didInitialScrollRef.current = true;
      scrollToLatest("auto");
      return;
    }

    if (isNearBottomRef.current) {
      scrollToLatest("auto");
      setShowScrollToLatest(false);
    } else {
      setShowScrollToLatest(true);
    }
  }, [messages, scrollToLatest]);

  const handleMessagesScroll = useCallback(() => {
    const nearBottom = checkNearBottom();
    isNearBottomRef.current = nearBottom;
    setShowScrollToLatest(!nearBottom);
  }, [checkNearBottom]);

  const makeMsg = (partial: Partial<Message>): Message => ({
    id: `new-${Date.now()}`,
    chatId: chat.id,
    senderId: currentUserId || "me",
    text: "",
    createdAt: new Date().toISOString(),
    timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    status: "sent",
    type: "text",
    ...(replyingTo ? {
      replyTo: {
        id: replyingTo.id,
        senderId: replyingTo.senderId,
        text: replyingTo.text,
        type: replyingTo.type,
      }
    } : {}),
    ...partial,
  });

  const addMsg = (partial: Partial<Message>, apiExtra?: { media?: File[]; originalFileName?: string }) => {
    const hasUpload = Boolean(apiExtra?.media?.length);
    const msg = makeMsg({
      ...partial,
      status: hasUpload ? "uploading" : (partial.status ?? "sent"),
      uploadProgress: hasUpload ? 0 : undefined,
    });
    setMessages((prev) => [...prev, msg]);
    setReplyingTo(null);
    setEditingMessage(null);

    const outgoingType = msg.type === "document" ? "file" : (msg.type === "poll" ? "text" : msg.type);
    const outgoingBody = msg.type === "poll" && msg.poll ? encodePollToBody(msg.poll) : msg.text;

    const sendPayload = async () => {
      if (hasUpload && apiExtra?.media?.length) {
        const files = apiExtra.media;
        const fileWeights = files.map((f) => Math.max(1, f.size));
        const totalWeight = fileWeights.reduce((a, b) => a + b, 0);
        const perFileProgress = new Array(files.length).fill(0);
        const updateAggregateProgress = () => {
          const weightedLoaded = perFileProgress.reduce(
            (sum, p, i) => sum + (p / 100) * fileWeights[i],
            0
          );
          const pct = Math.max(0, Math.min(100, Math.round((weightedLoaded / totalWeight) * 100)));
          setMessages((prev) =>
            prev.map((m) => (m.id === msg.id ? { ...m, status: "uploading", uploadProgress: pct } : m))
          );
        };

        const uploaded_media: Array<{ key: string; file_type: string; file_size?: number }> = [];

        for (let i = 0; i < files.length; i += 1) {
          const file = files[i];
          const fileType = file.type || "application/octet-stream";
          const upload = await generateMessageUploadUrl(chat.id, {
            file_name: file.name,
            file_type: fileType,
            file_size: file.size,
          });

          await uploadFileToPresignedUrl(
            upload.upload_url,
            file,
            upload.upload_headers || {},
            (pct) => {
              perFileProgress[i] = pct;
              updateAggregateProgress();
            }
          );

          uploaded_media.push({
            key: upload.key,
            file_type: fileType,
            file_size: file.size,
          });
        }

        return apiSendMessage(chat.id, {
          body: outgoingBody,
          type: outgoingType,
          reply_to: msg.replyTo?.id,
          uploaded_media,
          file_name: apiExtra?.originalFileName,
          original_file_name: apiExtra?.originalFileName,
        });
      }

      return apiSendMessage(chat.id, {
        body: outgoingBody,
        type: outgoingType,
        reply_to: msg.replyTo?.id,
        media: apiExtra?.media,
        file_name: apiExtra?.originalFileName,
        original_file_name: apiExtra?.originalFileName,
      });
    };

    sendPayload()
      .then((raw: any) => {
        const payload = raw?.data ?? raw;
        const media0 = payload?.media?.[0];
        const decodedPoll = decodePollFromBody(payload?.body ?? payload?.text);
        const normalizedType = inferIncomingMessageType(payload);
        const mediaUrl = media0?.file_url;

        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== msg.id) return m;
            return {
              ...m,
              id: payload?.id?.toString?.() || m.id,
              text: decodedPoll ? `📊 ${decodedPoll.question}` : (payload?.body ?? payload?.text ?? m.text),
              createdAt: payload?.created_at ?? m.createdAt,
              updatedAt: payload?.updated_at ?? m.updatedAt,
              timestamp: payload?.created_at
                ? new Date(payload.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                : m.timestamp,
              edited:
                isMessageEdited(payload),
              status: "sent",
              uploadProgress: undefined,
              type: normalizedType || m.type,
              imageUrl: normalizedType === "image" ? (mediaUrl ?? payload?.imageUrl ?? m.imageUrl) : m.imageUrl,
              videoUrl: normalizedType === "video" ? (mediaUrl ?? payload?.videoUrl ?? m.videoUrl) : m.videoUrl,
              fileUrl: normalizedType === "document" ? (mediaUrl ?? payload?.file_url ?? m.fileUrl) : m.fileUrl,
              audioUrl: normalizedType === "audio" ? (mediaUrl ?? payload?.audioUrl ?? m.audioUrl) : m.audioUrl,
              fileName: getPreferredFileName(payload, media0, mediaUrl) ?? m.fileName,
              fileSize: payload?.fileSize ?? payload?.file_size ?? formatFileSize(media0?.file_size) ?? m.fileSize,
              replyTo: mapReplyTo(payload) ?? m.replyTo,
              poll: decodedPoll ?? m.poll,
            };
          })
        );
      })
      .catch((err) => {
        console.warn("[API] Failed to send message:", err);
        const status = err?.response?.status;
        const apiMessage = err?.response?.data?.message;
        const description =
          status === 413
            ? "File is too large for server upload limit."
            : apiMessage || err?.message || "Upload failed";
        toast({
          title: "Failed to upload file",
          description,
          variant: "destructive",
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id ? { ...m, status: "failed", uploadProgress: undefined } : m
          )
        );
      });
  };

  const handleSend = (text: string) => addMsg({ text, type: "text" });
  const handleEditStart = (message: Message) => {
    if (message.type !== "text") return;
    if (!isServerMessageId(message.id)) return;
    setReplyingTo(null);
    setEditingMessage(message);
  };
  const handleEditSave = async (text: string) => {
    if (!editingMessage) return;
    try {
      const raw = await apiUpdateMessage(editingMessage.id, text);
      const payload = raw?.data ?? raw;
      const nextText = payload?.body ?? payload?.text ?? text;
      const nextUpdatedAt = payload?.updated_at ?? new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === editingMessage.id
            ? {
                ...m,
                text: nextText,
                updatedAt: nextUpdatedAt,
                edited: true,
              }
            : m
        )
      );
      setEditingMessage(null);
    } catch (err) {
      console.warn("[ChatView] Failed to update message:", err);
      toast({
        title: "Failed to update message",
        variant: "destructive",
      });
    }
  };
  const handleSendImage = (file: File, previewUrl: string, caption: string) => {
    if (file.type.startsWith("video/")) {
      addMsg({ text: caption, type: "video", videoUrl: previewUrl }, { media: [file] });
      return;
    }
    addMsg({ text: caption, type: "image", imageUrl: previewUrl }, { media: [file] });
  };
  const handleSendDocument = (file: File) => {
    const size = file.size < 1024 * 1024
      ? `${(file.size / 1024).toFixed(1)} KB`
      : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
    addMsg(
      { type: "document", text: file.name, fileName: file.name, fileSize: size },
      { media: [file], originalFileName: file.name }
    );
  };
  const handleSendAudio = (file: File, duration: number, audioUrl: string) =>
    addMsg({ type: "audio", audioDuration: duration, audioUrl }, { media: [file] });

  const handleCreatePoll = (question: string, options: PollOptionInput[]) => {
    const poll: Poll = {
      question,
      options: options.map((opt, i) => ({ id: `opt-${Date.now()}-${i}`, text: opt.text, imageUrl: opt.imageUrl, votes: [] })),
    };
    addMsg({ type: "poll", text: `📊 ${question}`, poll });
    setShowPollDialog(false);
  };

  const handlePollVote = async (messageId: string, optionId: string) => {
    const target = messages.find((m) => m.id === messageId);
    if (!target?.poll) return;
    const alreadyVoted = target.poll.options.some((o) =>
      o.votes.includes(currentUserId?.toString() || "me")
    );
    if (alreadyVoted) return;

    try {
      const raw = await apiVoteChatPoll(chat.id, messageId, optionId);
      const payload = raw?.data ?? raw;
      const decodedPoll = decodePollFromBody(payload?.body ?? payload?.text);
      if (!decodedPoll) {
        throw new Error("Server did not return updated poll payload.");
      }

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === messageId
            ? {
                ...msg,
                poll: decodedPoll,
                text: `📊 ${decodedPoll.question}`,
                edited: true,
                updatedAt: payload?.updated_at ?? new Date().toISOString(),
              }
            : msg
        )
      );
    } catch (err: any) {
      console.warn("[PollVote] Failed:", err);
      toast({
        title: "Vote failed",
        description:
          err?.response?.data?.message ||
          "Vote endpoint is not available yet. Backend persistence is required.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="relative flex flex-col h-full bg-dozi-chat">
      {incomingCall && (
        <IncomingCallNotification
          name={incomingCall.from || name}
          type={incomingCall.type}
          onAccept={handleAcceptIncoming}
          onReject={handleRejectIncoming}
        />
      )}
      {callType && (
        <CallScreen
          name={name}
          type={callType}
          callId={callId}
          callerId={callCallerId}
          participantIds={effectiveCallParticipantIds}
          isInitiator={callIsInitiator}
          authToken={callAuthToken}
          pip={callPip}
          onTogglePip={() => setCallPip((p) => !p)}
          onAddParticipants={chat.type === "group" ? openAddParticipantsDialog : undefined}
          onEnd={handleCallEnd}
        />
      )}
      {showAddParticipantsDialog && (
        <AddCallParticipantsDialog
          users={addParticipantsUsers}
          loading={addParticipantsLoading}
          submitting={addParticipantsSubmitting}
          onClose={() => {
            if (addParticipantsSubmitting) return;
            setShowAddParticipantsDialog(false);
          }}
          onSubmit={handleAddParticipants}
        />
      )}
      {!callType && ongoingCall && (
        <div className="absolute left-1/2 top-20 z-40 w-[min(92%,560px)] -translate-x-1/2 rounded-xl border border-primary/30 bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">
                Ongoing {ongoingCall.type === "video" ? "video" : "voice"} call
              </p>
              <p className="text-xs text-muted-foreground truncate">
                Tap join to re-enter this call
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleJoinOngoingCall}
                className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90"
              >
                Join call
              </button>
              <button
                onClick={clearOngoingCall}
                className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/80"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
      {previewImage && (
        <ImagePreview imageUrl={previewImage} onClose={() => setPreviewImage(null)} />
      )}

      {/* Header — WhatsApp-style teal */}
      <div className="flex items-center gap-3 px-4 py-2.5 bg-primary text-primary-foreground shadow-sm">
        <button
          onClick={onBack}
          className="md:hidden p-1 rounded-lg hover:bg-white/10 transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        {chat.type === "group" ? (
          <div className="h-10 w-10 rounded-full bg-white/15 flex items-center justify-center flex-shrink-0">
            <Users className="h-5 w-5" />
          </div>
        ) : (
          <ChatAvatar name={name} userId={otherUser?.id} size="sm" showPresence avatarUrl={otherUser.avatar}/>
        )}

        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-sm truncate">{name}</h2>
          <p className="text-xs text-primary-foreground/70 truncate">
            {chat.isTyping || typingUsers.size > 0 ? (
              <span className="text-primary-foreground/90">typing...</span>
            ) : (
              subtitle
            )}
          </p>
        </div>

        <div className="flex items-center gap-0.5">
          {chat.type === "group" && (
            <button
              onClick={() => setShowProjectBoard(true)}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors"
              title="Projects"
            >
              <FolderKanban className="h-5 w-5" />
            </button>
          )}
          <button
            onClick={() => handleStartCall("video")}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors"
          >
            <Video className="h-5 w-5" />
          </button>
          <button
            onClick={() => handleStartCall("audio")}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors"
          >
            <Phone className="h-5 w-5" />
          </button>
          <div className="relative" ref={headerMenuRef}>
            <button
              onClick={() => setShowHeaderMenu((prev) => !prev)}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors"
              title="More actions"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
            {showHeaderMenu && (
              <div className="absolute right-0 top-11 z-40 min-w-52 rounded-xl border border-border/70 bg-card/95 p-1.5 shadow-xl backdrop-blur">
                {chat.type === "group" ? (
                  <button
                    onClick={() => handleHeaderMenuAction("group-info")}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
                  >
                    <Info className="h-4 w-4" />
                    Group info
                  </button>
                ) : (
                  <button
                    onClick={() => handleHeaderMenuAction("view-contact")}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
                  >
                    <UserRound className="h-4 w-4" />
                    View contact
                  </button>
                )}
                <button
                  onClick={() => handleHeaderMenuAction("mute")}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
                >
                  <BellOff className="h-4 w-4" />
                  Mute notifications
                </button>
                <button
                  onClick={() => handleHeaderMenuAction("clear")}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4" />
                  Clear chat
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Messages — wallpaper background */}
      <div
        ref={messagesContainerRef}
        onScroll={handleMessagesScroll}
        className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3 space-y-1 chat-wallpaper"
      >
        {messages.map((msg, i) => {
          const prevMsg = messages[i - 1];
          const showDateDivider = !prevMsg || getDateKey(prevMsg) !== getDateKey(msg);
          const showSender = !prevMsg || prevMsg.senderId !== msg.senderId;
          return (
            <div key={msg.id}>
              {showDateDivider && (
                <div className="flex justify-center py-2">
                  <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-card/90 text-muted-foreground border border-border/60">
                    {formatDateLabel(msg)}
                  </span>
                </div>
              )}
              <MessageBubble
                message={msg}
                isGroup={chat.type === "group"}
                showSender={showSender}
                onReply={setReplyingTo}
                onEdit={handleEditStart}
                onImageClick={setPreviewImage}
                onPollVote={handlePollVote}
                participantNames={participantNames}
              />
            </div>
          );
        })}
        {/* Typing indicator bubble */}
        <AnimatePresence>
          {typingUsers.size > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex justify-start px-1 py-0.5"
            >
              <div className="bg-card rounded-2xl rounded-bl-md px-4 py-2.5 shadow-sm">
                {chat.type === "group" && (
                  <motion.p
                    key={Array.from(typingUsers.keys()).join(",")}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.15 }}
                    className="text-xs font-medium text-primary mb-1"
                  >
                    {Array.from(typingUsers.keys())
                      .map((id) => participants.find((p) => p.id === id)?.name || "Someone")
                      .join(", ")}
                  </motion.p>
                )}
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:0ms]" />
                  <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:150ms]" />
                  <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div ref={messagesEndRef} />
      </div>
      {showScrollToLatest && (
        <button
          onClick={() => {
            scrollToLatest("smooth");
            isNearBottomRef.current = true;
            setShowScrollToLatest(false);
          }}
          className="absolute bottom-20 right-4 z-20 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-2 text-xs font-medium text-primary-foreground shadow-lg hover:opacity-90 transition-opacity"
          title="Scroll to latest"
        >
          <ChevronDown className="h-4 w-4" />
          Latest
        </button>
      )}

      {showPollDialog && (
        <CreatePollDialog
          onClose={() => setShowPollDialog(false)}
          onCreated={handleCreatePoll}
        />
      )}

      {showProjectBoard && chat.type === "group" && (
        <ProjectBoard
          chatId={chat.id}
          participants={[
            { id: currentUserId || "me", name: useAuthStore.getState().user?.name || "You", avatar: useAuthStore.getState().user?.avatar || "", status: "", online: true },
            ...participantsAsUsers.filter((p) => p.id !== currentUserId?.toString() && p.id !== "me"),
          ]}
          projects={projects}
          onUpdateProjects={setProjects}
          onClose={() => setShowProjectBoard(false)}
          onSendReminder={(text) => addMsg({ text, type: "text" })}
        />
      )}

      {/* Input */}
      <MessageInput
        onSend={handleSend}
        onSaveEdit={handleEditSave}
        onTyping={(isTyping) => {
          sendTypingEvent(chat.id, isTyping).catch((err) => {
            console.warn("[Typing] Failed to send typing event:", err);
          });
        }}
        onSendImage={handleSendImage}
        onSendDocument={handleSendDocument}
        onSendAudio={handleSendAudio}
        onCreatePoll={() => setShowPollDialog(true)}
        replyingTo={replyingTo}
        editingMessage={editingMessage}
        onCancelReply={() => setReplyingTo(null)}
        onCancelEdit={() => setEditingMessage(null)}
        participants={participantsAsUsers}
        isGroup={chat.type === "group"}
      />
      {/* Group info panel */}
      <AnimatePresence>
        {showGroupInfo && chat.type === "group" && (
          <GroupInfoPanel
            conversationId={chat.id}
            name={name}
            participants={participants}
            avatarUrl={chat.groupLogo || chat.avatar}
            bannerUrl={chat.groupBanner}
            description={chat.groupDescription}
            onClose={() => setShowGroupInfo(false)}
            onUpdated={(updates) => {
              // Updates are reflected via Pusher events in production;
              // for immediate UI feedback we could lift state but keep it simple.
              setShowGroupInfo(false);
            }}
            onLeave={() => {
              setShowGroupInfo(false);
              onBack();
            }}
          />
        )}
      </AnimatePresence>

      {/* Private contact info panel */}
      <AnimatePresence>
        {showContactInfo && chat.type === "private" && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/30"
              onClick={() => setShowContactInfo(false)}
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 260, damping: 28 }}
              className="fixed right-0 top-0 z-50 h-full w-full max-w-md border-l border-border bg-background shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h3 className="text-sm font-semibold text-foreground">Contact info</h3>
                <button
                  onClick={() => setShowContactInfo(false)}
                  className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label="Close contact info"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 p-4">
                <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                  <ChatAvatar
                    name={otherUser?.name || name}
                    userId={otherUser?.id}
                    avatarUrl={otherUser?.avatar}
                    showPresence
                    size="lg"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-foreground">
                      {otherUser?.name || name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {otherUserOnline ? "Online" : otherUser?.lastSeen ? `Last seen ${otherUser.lastSeen}` : "Offline"}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-xs font-medium text-muted-foreground">Status</p>
                  <p className="mt-1 text-sm text-foreground">
                    {otherUser?.status?.trim() ? otherUser.status : "No status set"}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-xs font-medium text-muted-foreground">Actions</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        setShowContactInfo(false);
                        handleStartCall("audio");
                      }}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      Voice call
                    </button>
                    <button
                      onClick={() => {
                        setShowContactInfo(false);
                        handleStartCall("video");
                      }}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      Video call
                    </button>
                  </div>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
