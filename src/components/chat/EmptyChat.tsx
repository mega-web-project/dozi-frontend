import { MessageCircle, ArrowRight } from "lucide-react";

interface EmptyChatProps {
  onStartChat?: () => void;
}

export function EmptyChat({ onStartChat }: EmptyChatProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full w-full bg-muted/30 chat-wallpaper">
      <div className="text-center animate-fade-in">
        <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6 animate-float">
          <MessageCircle className="h-10 w-10 text-primary" />
        </div>
        <h2 className="text-2xl font-display font-bold text-foreground mb-2">
          Dozi Pro
        </h2>
        <p className="text-muted-foreground max-w-sm mx-auto mb-6 text-sm leading-relaxed">
          Send and receive messages without keeping your phone online.
          <br />
          Use Dozi Pro on up to 4 linked devices at a time.
        </p>
        {onStartChat && (
          <button
            onClick={onStartChat}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-primary-foreground font-medium text-sm hover:opacity-90 transition-all active:scale-95"
          >
            Start chatting
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
