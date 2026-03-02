import Pusher, { Channel } from "pusher-js";
import { PUSHER_CONFIG, API_BASE_URL } from "@/config/pusher";
import { useAuthStore } from "@/stores/authStore";

// Enable Pusher logging for debugging
Pusher.logToConsole = true;

// Singleton Pusher instance
let pusherInstance: Pusher | null = null;
let pusherAuthToken: string | null = null;

export function getPusher(): Pusher {
  const token = useAuthStore.getState().token;

  if (!token) {
    throw new Error("[Pusher] Missing auth token. Initialize Pusher only after login.");
  }

  // Recreate the client if auth token changed since last initialization.
  if (!pusherInstance || pusherAuthToken !== token) {
    if (pusherInstance) {
      pusherInstance.disconnect();
    }

    console.log(
      "[Pusher] Initializing with token:",
      "present",
      "auth URL:",
      `${API_BASE_URL}/broadcasting/auth`
    );

    pusherInstance = new Pusher(PUSHER_CONFIG.appKey, {
      cluster: PUSHER_CONFIG.cluster,
      forceTLS: true,
      enabledTransports: ["ws", "wss"],
      disableStats: true,
      channelAuthorization: {
        endpoint: `${API_BASE_URL}/broadcasting/auth`,
        transport: "ajax",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "ngrok-skip-browser-warning": "true",
        },
      },
    });

    pusherInstance.connection.bind("state_change", (states: { previous: string; current: string }) => {
      console.log("[Pusher] State:", states.previous, "→", states.current);
    });
    pusherInstance.connection.bind("error", (err: any) => {
      console.error("[Pusher] Connection error:", err);
    });

    pusherAuthToken = token;
  }

  return pusherInstance;
}

// Reset Pusher instance (call on login/logout to refresh token)
export function resetPusher(): void {
  if (pusherInstance) {
    pusherInstance.disconnect();
    pusherInstance = null;
  }
  pusherAuthToken = null;
}

export function subscribeToChannel(channelName: string): Channel {
  const pusher = getPusher();
  console.log(channelName);
  return pusher.subscribe(channelName);
}

export function unsubscribeFromChannel(channelName: string): void {
  // Cleanup can run after logout, when token has already been cleared.
  // Use existing instance if present; do not re-initialize/throw.
  if (!pusherInstance) return;
  pusherInstance.unsubscribe(channelName);
}
