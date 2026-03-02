import { Phone, PhoneOff, Video } from "lucide-react";
import { ChatAvatar } from "./Avatar";
import { useRingtone } from "@/hooks/use-ringtone";
import { cn } from "@/lib/utils";

interface IncomingCallNotificationProps {
  name: string;
  type: "audio" | "video";
  onAccept: () => void;
  onReject: () => void;
}

export function IncomingCallNotification({
  name,
  type,
  onAccept,
  onReject,
}: IncomingCallNotificationProps) {
  useRingtone(true);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
      <div className="bg-background rounded-3xl shadow-2xl border border-border p-8 flex flex-col items-center gap-6 w-[320px] max-w-[90vw]">
        {/* Pulsing avatar */}
        <div className="relative">
          <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
          <div className="absolute -inset-2 rounded-full bg-primary/10 animate-pulse" />
          <ChatAvatar name={name} size="lg" />
        </div>

        {/* Caller info */}
        <div className="text-center">
          <h2 className="text-lg font-bold text-foreground">{name}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Incoming {type === "video" ? "video" : "voice"} call...
          </p>
        </div>

        {/* Bouncing dots */}
        <div className="flex gap-1.5">
          <div className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "0ms" }} />
          <div className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "150ms" }} />
          <div className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "300ms" }} />
        </div>

        {/* Accept / Reject buttons */}
        <div className="flex items-center gap-8 mt-2">
          {/* Reject */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              onClick={onReject}
              className={cn(
                "h-16 w-16 rounded-full flex items-center justify-center",
                "bg-destructive text-destructive-foreground",
                "shadow-lg shadow-destructive/30",
                "hover:opacity-90 active:scale-95 transition-all",
                "animate-in zoom-in duration-300"
              )}
            >
              <PhoneOff className="h-7 w-7" />
            </button>
            <span className="text-xs text-muted-foreground">Decline</span>
          </div>

          {/* Accept */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              onClick={onAccept}
              className={cn(
                "h-16 w-16 rounded-full flex items-center justify-center",
                "bg-green-500 text-white",
                "shadow-lg shadow-green-500/30",
                "hover:opacity-90 active:scale-95 transition-all",
                "animate-in zoom-in duration-300"
              )}
            >
              {type === "video" ? (
                <Video className="h-7 w-7" />
              ) : (
                <Phone className="h-7 w-7" />
              )}
            </button>
            <span className="text-xs text-muted-foreground">Accept</span>
          </div>
        </div>
      </div>
    </div>
  );
}
