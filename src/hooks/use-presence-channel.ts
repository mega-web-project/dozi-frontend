import { useEffect } from "react";
import { subscribeToChannel, unsubscribeFromChannel } from "@/lib/pusher";
import { usePresenceStore } from "@/stores/presenceStore";
import { useAuthStore } from "@/stores/authStore";

/**
 * Subscribes to the `presence` channel and listens for `user.presence` events
 * broadcast by Laravel's UserOnlineStatus event.
 *
 * Event payload: { userId: number, online: boolean }
 */
export function usePresenceChannel() {
  const { setOnline, setOffline } = usePresenceStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    if (!isAuthenticated) return;

    const channelName = "presence";
    const channel = subscribeToChannel(channelName);

    channel.bind("user.presence", (data: { userId: number; online: boolean }) => {
      const id = data.userId.toString();
      if (data.online) {
        setOnline(id);
      } else {
        setOffline(id);
      }
    });

    return () => {
      channel.unbind_all();
      unsubscribeFromChannel(channelName);
    };
  }, [isAuthenticated, setOnline, setOffline]);
}
