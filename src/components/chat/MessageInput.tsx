import { useState, useRef, useEffect, useCallback } from "react";
import { Paperclip, Smile, Mic, Send, Image, FileText, Camera, X, AtSign, BarChart3, Music2, ExternalLink, Loader2, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { Message, User } from "@/types/chat";
import EmojiPicker, { Theme, EmojiClickData } from "emoji-picker-react";
import { useTheme } from "@/hooks/use-theme";
import { ChatAvatar } from "./Avatar";

interface MessageInputProps {
  onSend: (text: string) => void;
  onSaveEdit?: (text: string) => void;
  onTyping?: (isTyping: boolean) => void;
  onSendImage?: (file: File, previewUrl: string, caption: string) => void;
  onSendDocument?: (file: File) => void;
  onSendAudio?: (file: File, duration: number, audioUrl: string) => void;
  onCreatePoll?: () => void;
  replyingTo?: Message | null;
  editingMessage?: Message | null;
  onCancelReply?: () => void;
  onCancelEdit?: () => void;
  participants?: User[];
  isGroup?: boolean;
}

const URL_REGEX = /\b((https?:\/\/|www\.)[^\s<]+[^\s<\.)\],!?;:])/i;

type ComposerLinkPreview = {
  url: string;
  title?: string;
  description?: string;
  siteName?: string;
  image?: string;
};

function extractFirstUrl(text?: string): string | null {
  if (!text) return null;
  const match = text.match(URL_REGEX);
  if (!match?.[1]) return null;
  const candidate = match[1].trim();
  if (!candidate) return null;
  return candidate.startsWith("http://") || candidate.startsWith("https://")
    ? candidate
    : `https://${candidate}`;
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

function getPathPreview(url: string): string {
  try {
    const parsed = new URL(url);
    const path = `${parsed.pathname}${parsed.search}`.trim();
    return path && path !== "/" ? path : "";
  } catch {
    return "";
  }
}

function getShortDisplayUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./i, "");
    const path = u.pathname === "/" ? "" : u.pathname;
    const raw = `${host}${path}${u.search || ""}`;
    return raw.length > 42 ? `${raw.slice(0, 39)}...` : raw;
  } catch {
    return url.length > 42 ? `${url.slice(0, 39)}...` : url;
  }
}

export function MessageInput({ onSend, onSaveEdit, onTyping, onSendImage, onSendDocument, onSendAudio, onCreatePoll, replyingTo, editingMessage, onCancelReply, onCancelEdit, participants = [], isGroup = false }: MessageInputProps) {
  const [text, setText] = useState("");
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [composerPreview, setComposerPreview] = useState<ComposerLinkPreview | null>(null);
  const [composerPreviewLoading, setComposerPreviewLoading] = useState(false);
  const [dismissedPreviewUrl, setDismissedPreviewUrl] = useState<string | null>(null);
  const { theme } = useTheme();
  const [recordingTime, setRecordingTime] = useState(0);
  const recordingInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const audioChunks = useRef<Blob[]>([]);
  const recordingDurationRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastTypingSentAt = useRef(0);
  const typingStopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Filter participants for mention dropdown (exclude self)
  const mentionUsers = participants.filter((u) => u.id !== "me");
  const filteredMentions = mentionQuery !== null
    ? mentionUsers.filter((u) => (u.name || "").toLowerCase().includes(mentionQuery.toLowerCase()))
    : [];

  useEffect(() => {
    if (replyingTo) textareaRef.current?.focus();
  }, [replyingTo]);

  useEffect(() => {
    if (!editingMessage) return;
    setText(editingMessage.text || "");
    setMentionQuery(null);
    textareaRef.current?.focus();
  }, [editingMessage]);

  useEffect(() => {
    return () => {
      if (typingStopTimer.current) {
        clearTimeout(typingStopTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    const url = extractFirstUrl(text);
    if (!url) {
      setComposerPreview(null);
      setComposerPreviewLoading(false);
      setDismissedPreviewUrl(null);
      return;
    }
    if (dismissedPreviewUrl === url) {
      setComposerPreview(null);
      setComposerPreviewLoading(false);
      return;
    }

    const host = getHostname(url);
    setComposerPreview({ url, siteName: host || "Link" });
    setComposerPreviewLoading(true);
    const controller = new AbortController();

    const fetchPreview = async () => {
      try {
        const response = await fetch(
          `https://noembed.com/embed?url=${encodeURIComponent(url)}`,
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error("noembed unavailable");
        const data: any = await response.json();
        setComposerPreview({
          url,
          title: data?.title || data?.author_name || host || url,
          description: data?.provider_name || "",
          siteName: data?.provider_name || host || "Link",
          image: data?.thumbnail_url || undefined,
        });
      } catch {
        setComposerPreview({ url, siteName: host || "Link" });
      } finally {
        setComposerPreviewLoading(false);
      }
    };

    void fetchPreview();
    return () => controller.abort();
  }, [text, dismissedPreviewUrl]);

  // Detect @mention while typing
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);

    // Send start/stop typing with throttling to avoid flooding backend.
    if (onTyping) {
      if (val.trim().length > 0) {
        const now = Date.now();
        if (now - lastTypingSentAt.current >= 1500) {
          lastTypingSentAt.current = now;
          onTyping(true);
        }
        if (typingStopTimer.current) clearTimeout(typingStopTimer.current);
        typingStopTimer.current = setTimeout(() => {
          onTyping(false);
        }, 1800);
      } else {
        if (typingStopTimer.current) clearTimeout(typingStopTimer.current);
        onTyping(false);
      }
    }

    const cursorPos = e.target.selectionStart ?? val.length;
    const beforeCursor = val.slice(0, cursorPos);
    const atMatch = beforeCursor.match(/@(\w*)$/);

    if (atMatch && participants.length > 0) {
      setMentionQuery(atMatch[1]);
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  };

  const insertMention = (user: User) => {
    const cursorPos = textareaRef.current?.selectionStart ?? text.length;
    const beforeCursor = text.slice(0, cursorPos);
    const afterCursor = text.slice(cursorPos);
    const atIdx = beforeCursor.lastIndexOf("@");
    const newText = beforeCursor.slice(0, atIdx) + `@${user.name || "user"} ` + afterCursor;
    setText(newText);
    setMentionQuery(null);
    textareaRef.current?.focus();
  };

  const handleSend = () => {
    if (!text.trim()) return;
    onTyping?.(false);
    if (editingMessage && onSaveEdit) {
      onSaveEdit(text.trim());
    } else {
      onSend(text.trim());
    }
    setText("");
    setMentionQuery(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Handle mention navigation
    if (mentionQuery !== null && filteredMentions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionIndex((i) => (i + 1) % filteredMentions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionIndex((i) => (i - 1 + filteredMentions.length) % filteredMentions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        insertMention(filteredMentions[mentionIndex]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMentionQuery(null);
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunks.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(audioChunks.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const ext = mimeType.includes("ogg")
          ? "ogg"
          : mimeType.includes("mp4") || mimeType.includes("m4a")
          ? "m4a"
          : "webm";
        const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: mimeType });
        if (onSendAudio) onSendAudio(file, recordingDurationRef.current || 1, url);
      };
      mediaRecorder.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      recordingDurationRef.current = 0;
      recordingInterval.current = setInterval(() => {
        recordingDurationRef.current += 1;
        setRecordingTime(recordingDurationRef.current);
      }, 1000);
    } catch {
      console.error("Microphone access denied");
    }
  }, [onSendAudio]);

  const stopRecording = useCallback((send: boolean) => {
    if (recordingInterval.current) clearInterval(recordingInterval.current);
    if (mediaRecorder.current && mediaRecorder.current.state !== "inactive") {
      if (!send) {
        mediaRecorder.current.onstop = () => {
          mediaRecorder.current?.stream?.getTracks().forEach((t) => t.stop());
        };
      }
      mediaRecorder.current.stop();
    }
    setIsRecording(false);
    setRecordingTime(0);
    recordingDurationRef.current = 0;
  }, []);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onSendImage) {
      const url = URL.createObjectURL(file);
      onSendImage(file, url, file.name);
    }
    setShowAttachMenu(false);
    e.target.value = "";
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onSendDocument) {
      onSendDocument(file);
    }
    setShowAttachMenu(false);
    e.target.value = "";
  };

  const handleAudioSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onSendAudio) {
      const url = URL.createObjectURL(file);
      const audio = new Audio(url);
      audio.preload = "metadata";
      audio.onloadedmetadata = () => {
        const duration = Number.isFinite(audio.duration) && audio.duration > 0
          ? Math.round(audio.duration)
          : 1;
        onSendAudio(file, duration, url);
      };
      audio.onerror = () => {
        onSendAudio(file, 1, url);
      };
    }
    setShowAttachMenu(false);
    e.target.value = "";
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    return `${m}:${(s % 60).toString().padStart(2, "0")}`;
  };
  const documentAccept =
    ".pdf,.doc,.docx,.xls,.xlsx,.xlsm,.xlt,.xltx,.xltm,.csv,.txt,.rtf,.ppt,.pptx,.zip,.rar,.7z,.xlx,.xlxs," +
    "application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document," +
    "application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet," +
    "application/vnd.ms-excel.sheet.macroEnabled.12,text/csv,text/plain";

  if (isRecording) {
    return (
      <div className="px-3 py-2.5 bg-card border-t border-border">
        <div className="flex items-center gap-3">
          <button
            onClick={() => stopRecording(false)}
            className="p-2 rounded-full bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex-1 flex items-center gap-3">
            <div className="h-3 w-3 rounded-full bg-destructive animate-pulse-soft" />
            <span className="text-sm font-medium text-foreground tabular-nums">{formatTime(recordingTime)}</span>
            <div className="flex-1 flex gap-[2px] items-center h-6">
              {Array.from({ length: 40 }).map((_, i) => (
                <div
                  key={i}
                  className="w-[2px] rounded-full bg-primary/40"
                  style={{
                    height: `${6 + Math.sin((i + recordingTime) * 0.5) * 10 + Math.random() * 6}px`,
                  }}
                />
              ))}
            </div>
          </div>
          <button
            onClick={() => stopRecording(true)}
            className="p-2 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition-colors"
          >
            <Send className="h-5 w-5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-3 py-2.5 bg-card border-t border-border relative">
      <input ref={imageInputRef} type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={handleImageSelect} />
      <input ref={fileInputRef} type="file" accept={documentAccept} className="hidden" onChange={handleFileSelect} />
      <input ref={audioInputRef} type="file" accept="audio/*" className="hidden" onChange={handleAudioSelect} />

      {showAttachMenu && !editingMessage && (
        <div className="absolute bottom-full left-3 mb-2 bg-card rounded-2xl shadow-lg border border-border p-2 flex gap-1 animate-scale-in z-50">
          <button
            onClick={() => imageInputRef.current?.click()}
            className="flex flex-col items-center gap-1 p-3 rounded-xl hover:bg-muted transition-colors"
          >
            <div className="h-10 w-10 rounded-full bg-violet-500/10 flex items-center justify-center">
              <Image className="h-5 w-5 text-violet-500" />
            </div>
            <span className="text-[11px] text-muted-foreground">Photo</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center gap-1 p-3 rounded-xl hover:bg-muted transition-colors"
          >
            <div className="h-10 w-10 rounded-full bg-accent/10 flex items-center justify-center">
              <FileText className="h-5 w-5 text-accent" />
            </div>
            <span className="text-[11px] text-muted-foreground">Document</span>
          </button>
          <button
            onClick={() => audioInputRef.current?.click()}
            className="flex flex-col items-center gap-1 p-3 rounded-xl hover:bg-muted transition-colors"
          >
            <div className="h-10 w-10 rounded-full bg-sky-500/10 flex items-center justify-center">
              <Music2 className="h-5 w-5 text-sky-500" />
            </div>
            <span className="text-[11px] text-muted-foreground">Audio</span>
          </button>
          <button
            onClick={() => {
              if (imageInputRef.current) {
                imageInputRef.current.setAttribute("capture", "environment");
                imageInputRef.current.click();
              }
            }}
            className="flex flex-col items-center gap-1 p-3 rounded-xl hover:bg-muted transition-colors"
          >
            <div className="h-10 w-10 rounded-full bg-rose-500/10 flex items-center justify-center">
              <Camera className="h-5 w-5 text-rose-500" />
            </div>
            <span className="text-[11px] text-muted-foreground">Camera</span>
          </button>
          {isGroup && onCreatePoll && (
            <button
              onClick={() => { onCreatePoll(); setShowAttachMenu(false); setShowEmojiPicker(false); }}
              className="flex flex-col items-center gap-1 p-3 rounded-xl hover:bg-muted transition-colors"
            >
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <BarChart3 className="h-5 w-5 text-emerald-500" />
              </div>
              <span className="text-[11px] text-muted-foreground">Poll</span>
            </button>
          )}
        </div>
      )}

      {editingMessage && (
        <div className="flex items-center gap-2 mb-2 px-1 animate-fade-in">
          <div className="flex-1 bg-muted/50 rounded-lg px-3 py-2 border-l-2 border-primary">
            <p className="text-[11px] font-semibold text-primary">Editing message</p>
            <p className="text-xs text-muted-foreground truncate">
              {editingMessage.text || "Text message"}
            </p>
          </div>
          <button onClick={onCancelEdit} className="p-1 rounded-full hover:bg-muted transition-colors text-muted-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {replyingTo && !editingMessage && (
        <div className="flex items-center gap-2 mb-2 px-1 animate-fade-in">
          <div className="flex-1 bg-muted/50 rounded-lg px-3 py-2 border-l-2 border-primary">
            <p className="text-[11px] font-semibold text-primary">
              {replyingTo.senderId === "me" ? "You" : participants.find(u => u.id === replyingTo.senderId)?.name || "Unknown"}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {replyingTo.type === "audio" ? "🎤 Voice message" : replyingTo.type === "image" ? "📷 Photo" : replyingTo.text}
            </p>
          </div>
          <button onClick={onCancelReply} className="p-1 rounded-full hover:bg-muted transition-colors text-muted-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Mention dropdown */}
      {mentionQuery !== null && filteredMentions.length > 0 && (
        <div className="absolute bottom-full left-3 right-3 mb-2 bg-card rounded-xl shadow-lg border border-border overflow-hidden animate-scale-in z-50 max-h-48 overflow-y-auto scrollbar-thin">
          <div className="px-3 py-1.5 border-b border-border/50">
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium">
              <AtSign className="h-3 w-3" />
              Mention someone
            </div>
          </div>
          {filteredMentions.map((user, i) => (
            <button
              key={user.id}
              onClick={() => insertMention(user)}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors",
                i === mentionIndex ? "bg-primary/10" : "hover:bg-muted/50"
              )}
            >
              <ChatAvatar name={user.name || "User"} online={user.online} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{user.name || "User"}</p>
                <p className="text-[11px] text-muted-foreground truncate">{user.status || ""}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Emoji picker */}
      {showEmojiPicker && (
        <div className="absolute bottom-full left-0 mb-2 z-50 animate-scale-in">
          <EmojiPicker
            onEmojiClick={(emojiData: EmojiClickData) => {
              setText((prev) => prev + emojiData.emoji);
            }}
            theme={theme === "dark" ? Theme.DARK : Theme.LIGHT}
            width={320}
            height={380}
            searchPlaceholder="Search emoji..."
            previewConfig={{ showPreview: false }}
          />
        </div>
      )}

      {composerPreview && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => window.open(composerPreview.url, "_blank", "noopener,noreferrer")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              window.open(composerPreview.url, "_blank", "noopener,noreferrer");
            }
          }}
          className="group mb-2 w-full overflow-hidden rounded-2xl border border-border/80 bg-gradient-to-br from-card to-muted/30 text-left shadow-sm hover:border-primary/40 transition-colors"
        >
          {composerPreview.image && (
            <img src={composerPreview.image} alt={composerPreview.title || "Link preview"} className="aspect-[16/8] w-full object-cover" />
          )}
          <div className="px-3 py-2.5">
            <div className="mb-1 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDismissedPreviewUrl(composerPreview.url);
                }}
                className="rounded-full p-1 text-muted-foreground hover:bg-muted/80"
                title="Hide preview"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="text-[14px] font-semibold leading-snug text-foreground line-clamp-2 group-hover:text-primary transition-colors">
              {composerPreview.title || composerPreview.siteName || composerPreview.url}
            </p>
            {composerPreview.description && (
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground line-clamp-2">{composerPreview.description}</p>
            )}
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="truncate">{composerPreviewLoading ? "Loading preview..." : "Link preview"}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 font-medium text-foreground">
                Open
                <ExternalLink className="h-3 w-3" />
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 border-t border-border/70 pt-1.5 text-[10px] text-muted-foreground">
              {composerPreviewLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Globe className="h-3 w-3" />}
              <span className="truncate">
                {getShortDisplayUrl(composerPreview.url) || getPathPreview(composerPreview.url) || getHostname(composerPreview.url) || composerPreview.url}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-end gap-1.5">
        <button
          onClick={() => { setShowEmojiPicker(!showEmojiPicker); setShowAttachMenu(false); }}
          className={cn(
            "p-2 rounded-full transition-colors",
            showEmojiPicker ? "bg-primary/10 text-primary" : "hover:bg-muted text-muted-foreground"
          )}
        >
          <Smile className="h-5 w-5" />
        </button>
        <button
          onClick={() => { setShowAttachMenu(!showAttachMenu); setShowEmojiPicker(false); }}
          disabled={!!editingMessage}
          className={cn(
            "p-2 rounded-full transition-all",
            showAttachMenu ? "bg-primary/10 text-primary rotate-45" : "hover:bg-muted text-muted-foreground",
            editingMessage && "opacity-40 cursor-not-allowed"
          )}
        >
          <Paperclip className="h-5 w-5 transition-transform duration-200" />
        </button>

        <div className="flex-1 relative">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            onBlur={() => onTyping?.(false)}
            onFocus={() => { setShowAttachMenu(false); setShowEmojiPicker(false); }}
            placeholder="Message"
            rows={1}
            className="w-full resize-none rounded-2xl bg-muted px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-1 focus:ring-primary/40 transition-all max-h-32"
            style={{ minHeight: "40px" }}
          />
        </div>

        {text.trim() ? (
          <button
            onClick={handleSend}
            className="p-2.5 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition-all active:scale-95"
          >
            <Send className="h-5 w-5" />
          </button>
        ) : (
          <button
            onClick={startRecording}
            disabled={!!editingMessage}
            className="p-2.5 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Mic className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
}
