import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Message } from "@/types/chat";
import { Check, CheckCheck, FileText, Download, Play, Pause, Reply, Pencil, ExternalLink, FileArchive, FileImage, FileVideo, FileAudio, FileSpreadsheet, FileCode, FileJson, FileType, Loader2, AlertCircle, Globe } from "lucide-react";
import { PollBubble } from "./PollBubble";
import { useAuthStore } from "@/stores/authStore";

const EMOJI_ONLY_REGEX = /^[\p{Extended_Pictographic}\p{Emoji_Presentation}\u200d\ufe0f\s]+$/u;
const URL_REGEX = /\b((https?:\/\/|www\.)[^\s<]+[^\s<\.)\],!?;:])/i;
const linkPreviewCache = new Map<string, LinkPreviewData>();

type LinkPreviewData = {
  url: string;
  title?: string;
  description?: string;
  siteName?: string;
  image?: string;
  embedSrc?: string;
  isVideo?: boolean;
};

function getEmojiOnlyCount(text?: string) {
  const value = (text || "").trim();
  if (!value) return 0;
  if (!EMOJI_ONLY_REGEX.test(value)) return 0;
  return value.match(/[\p{Extended_Pictographic}\p{Emoji_Presentation}]/gu)?.length || 0;
}

function getEmojiTextClass(text?: string) {
  const count = getEmojiOnlyCount(text);
  if (count === 1) return "text-5xl leading-none";
  if (count === 2) return "text-4xl leading-none";
  if (count === 3) return "text-3xl leading-tight";
  if (count >= 4 && count <= 6) return "text-2xl leading-tight";
  return "text-sm leading-relaxed whitespace-pre-wrap";
}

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

function isDirectVideoUrl(url: string): boolean {
  const clean = (url || "").split("?")[0].toLowerCase();
  return /\.(mp4|webm|mov|m4v|ogg)$/i.test(clean);
}

function extractIframeSrc(html?: string): string | undefined {
  if (!html || typeof html !== "string") return undefined;
  const match = html.match(/<iframe[^>]*src=["']([^"']+)["'][^>]*>/i);
  if (!match?.[1]) return undefined;
  return match[1];
}

interface MessageBubbleProps {
  message: Message;
  isGroup: boolean;
  showSender: boolean;
  onReply?: (message: Message) => void;
  onEdit?: (message: Message) => void;
  onImageClick?: (url: string) => void;
  onPollVote?: (messageId: string, optionId: string) => void;
  participantNames?: Record<string, string>;
}

export function MessageBubble({ message, isGroup, showSender, onReply, onEdit, onImageClick, onPollVote, participantNames = {} }: MessageBubbleProps) {
  const currentUserId = useAuthStore((s) => s.user?.id);
  const isMine = message.is_me === true
    || message.senderId === "me"
    || (!!currentUserId && message.senderId?.toString() === currentUserId.toString());
  const senderName = participantNames[message.senderId] || "Unknown";
  const StatusIcon =
    message.status === "read"
      ? CheckCheck
      : message.status === "delivered"
      ? CheckCheck
      : message.status === "failed"
      ? AlertCircle
      : Check;

  return (
    <div
      className={cn(
        "flex animate-fade-in group/msg",
        isMine ? "justify-end" : "justify-start"
      )}
    >
      {isMine && onReply && (
        <button
          onClick={() => onReply(message)}
          className="self-center p-1 rounded-full opacity-0 group-hover/msg:opacity-100 hover:bg-muted transition-all mr-1 text-muted-foreground"
        >
          <Reply className="h-3.5 w-3.5" />
        </button>
      )}
      {isMine && onEdit && message.type === "text" && (
        <button
          onClick={() => onEdit(message)}
          className="self-center p-1 rounded-full opacity-0 group-hover/msg:opacity-100 hover:bg-muted transition-all mr-1 text-muted-foreground"
          title="Edit message"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}

      <div
        className={cn(
          "max-w-[75%] rounded-2xl shadow-sm overflow-hidden",
          isMine
            ? "bg-dozi-chat-bubble-out text-dozi-chat-bubble-out-fg rounded-tr-sm"
            : "bg-dozi-chat-bubble-in text-dozi-chat-bubble-in-fg rounded-tl-sm",
          message.type === "image" || message.type === "video" ? "p-1" : "px-3 py-2"
        )}
      >
        {isGroup && !isMine && showSender && (
          <p className={cn("text-xs font-semibold mb-0.5", (message.type === "image" || message.type === "video") && "px-2 pt-1.5")}
            style={{ color: `hsl(${(senderName.charCodeAt(0) ?? 0) * 37 % 360}, 60%, 45%)` }}
          >
            {senderName}
          </p>
        )}

        {message.replyTo && (
          <div className={cn(
            "rounded-lg px-2.5 py-1.5 mb-1.5 border-l-2",
            isMine
              ? "bg-white/10 border-white/40"
              : "bg-muted/50 border-primary"
          )}>
            <p className={cn("text-[11px] font-semibold", isMine ? "text-white/80" : "text-primary")}>
              {message.replyTo.senderId === "me" || message.replyTo.senderId === currentUserId?.toString() ? "You" : participantNames[message.replyTo!.senderId] || "Unknown"}
            </p>
            <p className={cn("text-[11px] truncate", isMine ? "text-white/60" : "text-muted-foreground")}>
              {message.replyTo.type === "audio" ? "Voice message" : message.replyTo.type === "image" ? "Photo" : message.replyTo.type === "video" ? "Video" : message.replyTo.text}
            </p>
          </div>
        )}

        {message.type === "image" && (
          <ImageContent
            message={message}
            isMine={isMine}
            onImageClick={onImageClick}
          />
        )}
        {message.type === "video" && (
          <VideoContent message={message} isMine={isMine} />
        )}
        {message.type === "document" && <DocumentContent message={message} isMine={isMine} />}
        {message.type === "audio" && <AudioContent message={message} isMine={isMine} />}
        {message.type === "poll" && message.poll && (
          <PollBubble
            poll={message.poll}
            isMine={isMine}
            voterId={currentUserId?.toString() || "me"}
            onVote={(optionId) => onPollVote?.(message.id, optionId)}
          />
        )}
        {message.type === "text" && (
          <div className="space-y-2">
            <p className={getEmojiTextClass(message.text)}>
              <MentionText text={message.text} isMine={isMine} participantNames={participantNames} />
            </p>
            <LinkPreviewContent text={message.text} isMine={isMine} />
          </div>
        )}

        {message.type !== "image" && message.type !== "video" && (
          <div
            className={cn(
              "flex items-center justify-end gap-1 mt-0.5",
              isMine ? "text-white/60" : "text-muted-foreground"
            )}
          >
            {message.edited && <span className="text-[10px]">edited</span>}
            <span className="text-[10px]">{message.timestamp}</span>
            {isMine && (
              message.status === "uploading" ? (
                <span className="inline-flex items-center gap-1 text-white/60">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {typeof message.uploadProgress === "number" && (
                    <span className="text-[9px]">{Math.round(message.uploadProgress)}%</span>
                  )}
                </span>
              ) : (
                <StatusIcon
                  className={cn(
                    "h-3.5 w-3.5 transition-colors",
                    message.status === "failed"
                      ? "text-destructive"
                      : message.status === "read"
                      ? "text-blue-400"
                      : "text-white/50"
                  )}
                />
              )
            )}
          </div>
        )}
      </div>

      {!isMine && onReply && (
        <button
          onClick={() => onReply(message)}
          className="self-center p-1 rounded-full opacity-0 group-hover/msg:opacity-100 hover:bg-muted transition-all ml-1 text-muted-foreground"
        >
          <Reply className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function MediaMeta({
  timestamp,
  isMine,
  status,
  uploadProgress,
}: {
  timestamp: string;
  isMine: boolean;
  status: Message["status"];
  uploadProgress?: number;
}) {
  const StatusIcon =
    status === "read"
      ? CheckCheck
      : status === "delivered"
      ? CheckCheck
      : status === "failed"
      ? AlertCircle
      : Check;
  return (
    <div className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] text-white">
      <span>{timestamp}</span>
      {isMine && (
        status === "uploading" ? (
          <span className="inline-flex items-center gap-1">
            <Loader2 className="h-3 w-3 animate-spin text-white/90" />
            {typeof uploadProgress === "number" && (
              <span className="text-[9px] text-white/90">{Math.round(uploadProgress)}%</span>
            )}
          </span>
        ) : (
          <StatusIcon className={cn("h-3 w-3", status === "failed" ? "text-red-300" : status === "read" ? "text-blue-300" : "text-white/80")} />
        )
      )}
    </div>
  );
}

function LinkPreviewContent({ text, isMine }: { text?: string; isMine: boolean }) {
  const url = useMemo(() => extractFirstUrl(text), [text]);
  const [preview, setPreview] = useState<LinkPreviewData | null>(() => {
    if (!url) return null;
    return linkPreviewCache.get(url) || null;
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!url) return;
    const cached = linkPreviewCache.get(url);
    if (cached) {
      setPreview(cached);
      return;
    }

    const host = getHostname(url);
    const fallback: LinkPreviewData = { url, siteName: host || "Link" };
    setPreview(fallback);
    setLoading(true);

    const controller = new AbortController();
    const fetchPreview = async () => {
      try {
        const response = await fetch(
          `https://noembed.com/embed?url=${encodeURIComponent(url)}`,
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error("No embed metadata");
        const data: any = await response.json();
        const embedSrc = extractIframeSrc(data?.html);
        const isVideo = data?.type === "video" || Boolean(embedSrc) || isDirectVideoUrl(url);
        const resolved: LinkPreviewData = {
          url,
          title: data?.title || data?.author_name || host || url,
          description: data?.provider_name || "",
          siteName: data?.provider_name || host || "Link",
          image: data?.thumbnail_url || undefined,
          embedSrc,
          isVideo,
        };
        linkPreviewCache.set(url, resolved);
        setPreview(resolved);
      } catch {
        linkPreviewCache.set(url, fallback);
        setPreview(fallback);
      } finally {
        setLoading(false);
      }
    };

    void fetchPreview();
    return () => controller.abort();
  }, [url]);

  if (!url) return null;

  const openLink = () => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const host = getHostname(url);
  const path = getPathPreview(url);
  const shortUrl = getShortDisplayUrl(url);
  const directVideo = isDirectVideoUrl(url);
  const showVideoEmbed = Boolean(preview?.embedSrc) || directVideo;

  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-2xl border text-left shadow-sm transition-all",
        isMine
          ? "border-white/20 bg-gradient-to-br from-white/12 to-white/5"
          : "border-border/80 bg-gradient-to-br from-card to-muted/30"
      )}
    >
      {showVideoEmbed ? (
        <div className="relative aspect-video w-full overflow-hidden bg-black">
          {preview?.embedSrc ? (
            <iframe
              src={preview.embedSrc}
              className="h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              loading="lazy"
              title={preview?.title || "Video preview"}
            />
          ) : (
            <video
              src={url}
              controls
              preload="metadata"
              playsInline
              className="h-full w-full bg-black object-cover"
            />
          )}
        </div>
      ) : preview?.image ? (
        <img
          src={preview.image}
          alt={preview.title || "Link preview"}
          className="aspect-[16/8] w-full object-cover"
          loading="lazy"
        />
      ) : null}
      <div className="px-3 py-2.5">
        <p className={cn("line-clamp-2 text-[14px] font-semibold leading-snug", isMine ? "text-white" : "text-foreground")}>
          {preview?.title || host || url}
        </p>
        {preview?.description && (
          <p className={cn("mt-1 line-clamp-2 text-[12px] leading-relaxed", isMine ? "text-white/75" : "text-muted-foreground")}>
            {preview.description}
          </p>
        )}
        <div className={cn("mt-2 flex items-center justify-between gap-2 text-[11px]", isMine ? "text-white/75" : "text-muted-foreground")}>
          <span className="truncate max-w-[190px]">{showVideoEmbed ? "Video preview" : "Link preview"}</span>
          <button
            type="button"
            onClick={openLink}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors",
              isMine ? "bg-white/15 hover:bg-white/25 text-white" : "bg-muted hover:bg-muted/80 text-foreground"
            )}
          >
            Open
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
        <div className={cn(
          "mt-1.5 flex items-center gap-1.5 border-t pt-1.5 text-[10px]",
          isMine ? "border-white/15 text-white/70" : "border-border/70 text-muted-foreground"
        )}>
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Globe className="h-3 w-3" />}
          <span className="truncate">{shortUrl || path || host || url}</span>
        </div>
      </div>
    </div>
  );
}

function ImageContent({ message, isMine, onImageClick }: { message: Message; isMine: boolean; onImageClick?: (url: string) => void }) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="space-y-1.5">
      <div
        className="relative w-[210px] sm:w-[240px] h-[140px] sm:h-[160px] overflow-hidden rounded-xl bg-black/15 cursor-pointer"
        onClick={() => message.imageUrl && onImageClick?.(message.imageUrl)}
      >
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-6 w-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          </div>
        )}
        <img
          src={message.imageUrl}
          alt={message.text || "Shared image"}
          className={cn(
            "h-full w-full object-cover rounded-xl transition-opacity",
            loaded ? "opacity-100" : "opacity-0"
          )}
          onLoad={() => setLoaded(true)}
        />
        <MediaMeta timestamp={message.timestamp} isMine={isMine} status={message.status} uploadProgress={message.uploadProgress} />
      </div>
      {message.text && (
        <p className="text-sm leading-relaxed whitespace-pre-wrap px-2">{message.text}</p>
      )}
    </div>
  );
}

function VideoContent({ message, isMine }: { message: Message; isMine: boolean }) {
  return (
    <div className="space-y-1.5">
      <div className="relative rounded-xl overflow-hidden bg-black min-h-[120px]">
        <video
          src={message.videoUrl}
          controls
          preload="metadata"
          playsInline
          className="w-full max-h-[360px] rounded-xl bg-black"
        />
        <MediaMeta timestamp={message.timestamp} isMine={isMine} status={message.status} uploadProgress={message.uploadProgress} />
      </div>
      {message.text && (
        <p className="text-sm leading-relaxed whitespace-pre-wrap px-2">{message.text}</p>
      )}
    </div>
  );
}

function DocumentContent({ message, isMine }: { message: Message; isMine: boolean }) {
  const downloadUrl = message.fileUrl || message.imageUrl;
  const displayName = message.fileName || "Attachment";
  const ext = useMemo(() => {
    const fromName = displayName.includes(".") ? displayName.split(".").pop() : "";
    if (fromName) return fromName.toLowerCase();
    const cleanUrl = (downloadUrl || "").split("?")[0];
    const fromUrl = cleanUrl.includes(".") ? cleanUrl.split(".").pop() : "";
    return (fromUrl || "").toLowerCase();
  }, [displayName, downloadUrl]);
  const FileIcon = useMemo(() => {
    if (!ext) return FileText;

    if (["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "tif", "tiff", "ico", "heic"].includes(ext)) {
      return FileImage;
    }
    if (["mp4", "mov", "webm", "mkv", "avi", "m4v", "flv", "wmv"].includes(ext)) {
      return FileVideo;
    }
    if (["mp3", "wav", "ogg", "m4a", "aac", "flac", "wma"].includes(ext)) {
      return FileAudio;
    }
    if (["zip", "rar", "7z", "tar", "gz", "bz2", "xz"].includes(ext)) {
      return FileArchive;
    }
    if (["xls", "xlsx", "csv", "ods", "tsv"].includes(ext)) {
      return FileSpreadsheet;
    }
    if (["json", "jsonl", "yaml", "yml", "xml"].includes(ext)) {
      return FileJson;
    }
    if ([
      "js", "jsx", "ts", "tsx", "py", "java", "kt", "go", "rs", "rb", "php",
      "c", "h", "cpp", "hpp", "cs", "swift", "sql", "sh", "bash", "ps1", "html", "css", "scss",
    ].includes(ext)) {
      return FileCode;
    }
    if (["pdf", "doc", "docx", "ppt", "pptx", "odt", "rtf", "txt", "md", "pages"].includes(ext)) {
      return FileType;
    }
    return FileText;
  }, [ext]);

  const handleDownload = useCallback(async () => {
    if (!downloadUrl) return;

    try {
      const res = await fetch(downloadUrl);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = displayName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      // Fallback still avoids opening a new tab.
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = displayName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  }, [displayName, downloadUrl]);
  const handleOpen = useCallback(() => {
    if (!downloadUrl) return;
    window.open(downloadUrl, "_blank", "noopener,noreferrer");
  }, [downloadUrl]);

  return (
    <div className={cn("rounded-xl overflow-hidden", isMine ? "bg-white/10" : "bg-muted/50")}>
      <div className="flex items-center gap-3 p-2.5">
        <div className={cn(
          "h-11 w-11 rounded-lg flex items-center justify-center flex-shrink-0",
          isMine ? "bg-white/15 text-white" : "bg-primary/10 text-primary"
        )}>
          <FileIcon className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{displayName}</p>
          <div className="flex items-center gap-1.5">
            <p className={cn("text-[11px]", isMine ? "text-white/70" : "text-muted-foreground")}>
              {message.fileSize || "File"}
            </p>
            {ext && (
              <span
                className={cn(
                  "text-[10px] px-1.5 py-0.5 rounded uppercase font-semibold tracking-wide",
                  isMine ? "bg-white/15 text-white/85" : "bg-primary/10 text-primary/80"
                )}
              >
                {ext}
              </span>
            )}
          </div>
        </div>
      </div>
      <div
        className={cn(
          "flex items-center justify-end gap-1.5 px-2.5 pb-2.5",
          isMine ? "text-white/85" : "text-muted-foreground"
        )}
      >
        <button
          type="button"
          onClick={handleOpen}
          disabled={!downloadUrl}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
            isMine ? "bg-white/15 hover:bg-white/20" : "bg-muted hover:bg-muted/80",
            !downloadUrl && "opacity-40 cursor-not-allowed"
          )}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open
        </button>
        <button
          type="button"
          onClick={handleDownload}
          disabled={!downloadUrl}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
            isMine ? "bg-white/15 hover:bg-white/20" : "bg-muted hover:bg-muted/80",
            !downloadUrl && "opacity-40 cursor-not-allowed"
          )}
        >
          <Download className="h-3.5 w-3.5" />
          Download
        </button>
      </div>
    </div>
  );
}

function AudioContent({ message, isMine }: { message: Message; isMine: boolean }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(message.audioDuration || 0);
  const formatClock = useCallback((seconds: number) => {
    const safe = Math.max(0, Math.floor(seconds || 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }, []);

  const waveHeights = useMemo(
    () => Array.from({ length: 28 }, (_, i) => 4 + Math.sin(i * 0.7) * 8 + Math.random() * 8),
    []
  );

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const ensureAudio = useCallback(() => {
    if (!message.audioUrl) return null;
    if (audioRef.current) return audioRef.current;

    const audio = new Audio(message.audioUrl);
    audioRef.current = audio;
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    audio.ontimeupdate = () => setCurrentTime(audio.currentTime || 0);
    audio.onended = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    return audio;
  }, [message.audioUrl]);

  const togglePlay = useCallback(() => {
    const audio = ensureAudio();
    if (!audio) return;

    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }

    void audio.play().then(() => setPlaying(true)).catch(() => {
      setPlaying(false);
    });
  }, [ensureAudio, playing]);

  const handleSeek = useCallback((value: number) => {
    const audio = ensureAudio();
    if (!audio || !Number.isFinite(value)) return;
    audio.currentTime = value;
    setCurrentTime(value);
  }, [ensureAudio]);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="flex items-center gap-2.5 min-w-[200px]">
      <button
        onClick={togglePlay}
        className={cn(
          "h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0 transition-colors",
          isMine ? "bg-white/15 hover:bg-white/25" : "bg-primary/10 hover:bg-primary/20"
        )}
      >
        {playing ? (
          <Pause className={cn("h-4 w-4", isMine ? "text-white" : "text-primary")} />
        ) : (
          <Play className={cn("h-4 w-4 ml-0.5", isMine ? "text-white" : "text-primary")} />
        )}
      </button>
      <div className="flex-1 space-y-1.5">
        <div className="flex gap-[2px] items-end h-5">
          {waveHeights.map((h, i) => (
            <div
              key={i}
              className={cn(
                "w-[3px] rounded-full transition-colors",
                i <= Math.floor((progress / 100) * waveHeights.length)
                  ? (isMine ? "bg-white/70" : "bg-primary/50")
                  : (isMine ? "bg-white/35" : "bg-muted-foreground/30")
              )}
              style={{ height: `${h}px` }}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.1}
          value={Math.min(currentTime, duration || 1)}
          onChange={(e) => handleSeek(Number(e.target.value))}
          className={cn(
            "w-full h-1.5 rounded-lg appearance-none cursor-pointer",
            isMine ? "accent-white" : "accent-primary"
          )}
        />
        <div className={cn("text-[10px] flex items-center justify-between", isMine ? "text-white/60" : "text-muted-foreground")}>
          <span>{formatClock(currentTime)}</span>
          <span>{formatClock(duration)}</span>
        </div>
      </div>
    </div>
  );
}

function MentionText({ text, isMine, participantNames = {} }: { text: string; isMine: boolean; participantNames?: Record<string, string> }) {
  if (!text) return null;
  const parts = text.split(/(@\w[\w\s]*?\b)/g);
  const knownNames = Object.values(participantNames).map((n) => n.toLowerCase());

  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("@")) {
          const nameCandidate = part.slice(1).trim().toLowerCase();
          const isValidMention = knownNames.some((n) => n.startsWith(nameCandidate) || nameCandidate.startsWith(n.split(" ")[0].toLowerCase()));
          if (isValidMention) {
            return (
              <span
                key={i}
                className={cn(
                  "font-semibold",
                  isMine ? "text-white" : "text-primary"
                )}
              >
                {part}
              </span>
            );
          }
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

