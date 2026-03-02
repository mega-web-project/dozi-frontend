import { create } from "zustand";

interface PresenceState {
  onlineUsers: Set<string>;
  /** Last seen timestamps keyed by user ID */
  lastSeen: Record<string, string>;
  setOnline: (userId: string) => void;
  setOffline: (userId: string) => void;
  setOnlineBulk: (userIds: string[]) => void;
  isOnline: (userId: string) => boolean;
  getLastSeen: (userId: string) => string | undefined;
}

function formatLastSeen(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);

  if (diffMins < 1) return "last seen just now";
  if (diffMins < 60) return `last seen ${diffMins}m ago`;
  if (diffHours < 24) return `last seen ${diffHours}h ago`;

  const isToday = now.toDateString() === date.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = yesterday.toDateString() === date.toDateString();

  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (isToday) return `last seen today at ${time}`;
  if (isYesterday) return `last seen yesterday at ${time}`;
  return `last seen ${date.toLocaleDateString([], { month: "short", day: "numeric" })} at ${time}`;
}

export const usePresenceStore = create<PresenceState>((set, get) => ({
  onlineUsers: new Set<string>(),
  lastSeen: {},
  setOnline: (userId) =>
    set((state) => {
      const next = new Set(state.onlineUsers);
      next.add(userId);
      return { onlineUsers: next };
    }),
  setOffline: (userId) =>
    set((state) => {
      const next = new Set(state.onlineUsers);
      next.delete(userId);
      return {
        onlineUsers: next,
        lastSeen: { ...state.lastSeen, [userId]: formatLastSeen(new Date()) },
      };
    }),
  setOnlineBulk: (userIds) =>
    set(() => ({ onlineUsers: new Set(userIds) })),
  isOnline: (userId) => get().onlineUsers.has(userId),
  getLastSeen: (userId) => get().lastSeen[userId],
}));
