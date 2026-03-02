import { useState } from "react";
import { cn } from "@/lib/utils";
import { Poll } from "@/types/chat";
import { BarChart3, Check } from "lucide-react";

interface PollBubbleProps {
  poll: Poll;
  isMine: boolean;
  onVote: (optionId: string) => void;
  voterId?: string;
}

export function PollBubble({ poll, isMine, onVote, voterId = "me" }: PollBubbleProps) {
  const totalVotes = poll.options.reduce((sum, o) => sum + o.votes.length, 0);
  const myVotes = poll.options.filter((o) => o.votes.includes(voterId)).map((o) => o.id);
  const hasVoted = myVotes.length > 0;
  const showResults = totalVotes > 0;
  const hasImages = poll.options.some((o) => o.imageUrl);

  return (
    <div className={cn("min-w-[240px]", hasImages ? "max-w-[340px]" : "max-w-[300px]")}>
      <div className="flex items-center gap-2 mb-2">
        <BarChart3 className={cn("h-4 w-4", isMine ? "text-white/70" : "text-primary")} />
        <span className={cn("text-[11px] font-medium uppercase tracking-wider", isMine ? "text-white/50" : "text-muted-foreground")}>
          Poll
        </span>
      </div>
      <p className="text-sm font-semibold mb-3 leading-snug">{poll.question}</p>

      <div className={cn("gap-1.5", hasImages ? "grid grid-cols-2" : "space-y-1.5")}>
        {poll.options.map((option) => {
          const pct = totalVotes > 0 ? Math.round((option.votes.length / totalVotes) * 100) : 0;
          const isSelected = myVotes.includes(option.id);

          return (
            <button
              key={option.id}
              onClick={() => {
                if (hasVoted) return;
                onVote(option.id);
              }}
              disabled={hasVoted}
              className={cn(
                "w-full rounded-lg text-left relative overflow-hidden transition-all text-sm",
                hasImages ? "flex flex-col" : "px-3 py-2",
                hasVoted
                  ? "cursor-default opacity-95"
                  : isMine
                    ? "hover:bg-white/15"
                    : "hover:bg-muted/60",
                isMine ? "bg-white/10" : "bg-muted/40"
              )}
            >
              {/* Option image */}
              {option.imageUrl && (
                <div className="relative w-full aspect-square overflow-hidden rounded-t-lg">
                  <img
                    src={option.imageUrl}
                    alt={option.text}
                    className="w-full h-full object-cover"
                  />
                  {hasVoted && isSelected && (
                    <div className={cn(
                      "absolute top-2 right-2 h-6 w-6 rounded-full flex items-center justify-center shadow-md",
                      isMine ? "bg-white/80" : "bg-primary"
                    )}>
                      <Check className={cn("h-3.5 w-3.5", isMine ? "text-foreground" : "text-primary-foreground")} />
                    </div>
                  )}
                  {/* Overlay with percentage */}
                  {showResults && (
                    <div className={cn(
                      "absolute inset-0 flex items-end justify-center pb-2",
                      "bg-gradient-to-t from-black/50 to-transparent"
                    )}>
                      <span className="text-lg font-bold text-white tabular-nums drop-shadow-md">
                        {option.votes.length}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Text + progress for non-image or below image */}
              <div className={cn("relative", hasImages ? "px-2.5 py-2" : "")}>
                {/* Progress bar background (text-only options) */}
                {!option.imageUrl && showResults && (
                  <div
                    className={cn(
                      "absolute inset-0 rounded-lg transition-all duration-500 ease-out",
                      isSelected
                        ? "bg-emerald-500/30"
                        : "bg-emerald-500/18"
                    )}
                    style={{ width: `${totalVotes > 0 ? Math.round((option.votes.length / totalVotes) * 100) : 0}%` }}
                  />
                )}

                <div className={cn("relative flex items-center justify-between gap-2", !option.imageUrl && "")}>
                  <div className="flex items-center gap-2 min-w-0">
                    {!option.imageUrl && hasVoted && isSelected && (
                      <div className={cn(
                        "h-4 w-4 rounded-full flex items-center justify-center flex-shrink-0",
                        "bg-emerald-500/30"
                      )}>
                        <Check className="h-2.5 w-2.5 text-emerald-200" />
                      </div>
                    )}
                    {!option.imageUrl && !hasVoted && (
                      <div className={cn(
                        "h-4 w-4 rounded-full border-2 flex-shrink-0",
                        isMine ? "border-white/40" : "border-muted-foreground/30"
                      )} />
                    )}
                    <span className={cn("truncate text-xs", hasImages && "text-[12px]", isSelected && "font-medium")}>{option.text}</span>
                  </div>
                  {!option.imageUrl && showResults && (
                    <span className={cn(
                      "text-xs font-medium flex-shrink-0 tabular-nums",
                      "text-emerald-300"
                    )}>
                      {option.votes.length}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <p className={cn(
        "text-[11px] mt-2",
        isMine ? "text-white/45" : "text-muted-foreground/60"
      )}>
        {totalVotes} vote{totalVotes !== 1 ? "s" : ""}
      </p>
    </div>
  );
}
