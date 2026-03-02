import { Phone, Video, PhoneIncoming, PhoneOutgoing, PhoneMissed, ArrowLeft } from "lucide-react";
import { CallRecord } from "@/types/chat";
import { ChatAvatar } from "./Avatar";
import { cn } from "@/lib/utils";

interface CallHistoryListProps {
  calls: CallRecord[];
  onClose: () => void;
  onCallBack: (contactId: string, type: "audio" | "video") => void;
  /** Map of contactId → name for display (from real conversation data) */
  contactNames?: Record<string, string>;
}

function formatDuration(seconds: number): string {
  if (seconds === 0) return "No answer";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return `${h}h ${rm}m`;
  }
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

const directionConfig = {
  incoming: { icon: PhoneIncoming, label: "Incoming", color: "text-green-500" },
  outgoing: { icon: PhoneOutgoing, label: "Outgoing", color: "text-blue-500" },
  missed: { icon: PhoneMissed, label: "Missed", color: "text-destructive" },
};

export function CallHistoryList({ calls, onClose, onCallBack, contactNames = {} }: CallHistoryListProps) {
  // Group by date
  const grouped = calls.reduce<Record<string, CallRecord[]>>((acc, call) => {
    (acc[call.date] ??= []).push(call);
    return acc;
  }, {});

  return (
    <div className="flex flex-col h-full bg-card">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-primary text-primary-foreground">
        <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/10 transition-colors">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h2 className="text-lg font-display font-semibold">Call History</h2>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {Object.entries(grouped).map(([date, dateCalls]) => (
          <div key={date}>
            <div className="px-4 py-2 bg-muted/50">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{date}</span>
            </div>
            {dateCalls.map((call) => {
              const contactName = contactNames[call.contactId] || `User ${call.contactId}`;
              const dir = directionConfig[call.direction];
              const DirIcon = dir.icon;

              return (
                <div
                  key={call.id}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors border-b border-border/50"
                >
                  <ChatAvatar name={contactName} size="sm" />

                  <div className="flex-1 min-w-0">
                    <p className={cn("text-sm font-medium truncate", call.direction === "missed" && "text-destructive")}>
                      {contactName}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <DirIcon className={cn("h-3 w-3", dir.color)} />
                      <span className="text-xs text-muted-foreground">
                        {dir.label} · {call.type === "video" ? "Video" : "Audio"} · {formatDuration(call.duration)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{call.timestamp}</span>
                    <button
                      onClick={() => onCallBack(call.contactId, call.type)}
                      className="p-2 rounded-full hover:bg-primary/10 text-primary transition-colors"
                      title={`${call.type === "video" ? "Video" : "Audio"} call`}
                    >
                      {call.type === "video" ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

        {calls.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Phone className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm">No call history yet</p>
          </div>
        )}
      </div>
    </div>
  );
}
