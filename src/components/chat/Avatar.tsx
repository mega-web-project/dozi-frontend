import { cn } from "@/lib/utils";
import { usePresenceStore } from "@/stores/presenceStore";

interface AvatarProps {
  name: string;
  online?: boolean;
  /** If provided, presence store will be used to determine online status */
  userId?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  avatarUrl?: string;
}

const sizeClasses = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-9 w-9 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-lg",
};

const getInitials = (name: string) =>
  (name || "?").split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();

const colors = [
  "bg-teal-600", "bg-sky-600", "bg-amber-600", "bg-rose-500",
  "bg-violet-600", "bg-emerald-600", "bg-orange-600", "bg-indigo-500",
];

const getColor = (name: string) => colors[(name?.charCodeAt(0) ?? 0) % colors.length];

export function ChatAvatar({ name, online, userId, size = "md", className, avatarUrl, showPresence = false }: AvatarProps & { showPresence?: boolean }) {
  // Use presence store for real-time status if userId is provided
  const storeOnline = usePresenceStore((s) => userId ? s.onlineUsers.has(userId) : undefined);
  const isOnline = storeOnline !== undefined ? storeOnline : online;
  const shouldShowDot = showPresence || isOnline !== undefined;



  return (
    <div className={cn("relative flex-shrink-0", className)}>
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className={cn("rounded-full object-cover", sizeClasses[size])}
        />
      ) : (
        <div
          className={cn(
            "rounded-full flex items-center justify-center font-semibold text-white",
            sizeClasses[size],
            getColor(name)
          )}
        >
          {getInitials(name)}
        </div>
      )}
      {shouldShowDot && (
        <span
          className={cn(
            "absolute bottom-0 right-0 rounded-full border-2 border-card",
            size === "xs" ? "h-2 w-2" : size === "sm" ? "h-2.5 w-2.5" : size === "md" ? "h-3 w-3" : "h-4 w-4",
            isOnline ? "bg-online" : "bg-muted-foreground/40"
          )}
        />
      )}
    </div>
  );
}
