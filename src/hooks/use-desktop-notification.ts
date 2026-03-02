import { useCallback, useMemo, useState } from "react";

/**
 * Browser notification helper for message alerts.
 */
export function useDesktopNotification() {
  const isSupported = useMemo(() => typeof window !== "undefined" && "Notification" in window, []);
  const [permission, setPermission] = useState<NotificationPermission>(
    isSupported ? Notification.permission : "denied"
  );

  const requestPermission = useCallback(async () => {
    if (!isSupported) return "denied" as NotificationPermission;
    if (permission === "granted") return "granted" as NotificationPermission;
    const next = await Notification.requestPermission();
    setPermission(next);
    return next;
  }, [isSupported, permission]);

  const notify = useCallback((title: string, body: string) => {
    if (!isSupported) return;
    if (document.hasFocus()) return;
    if (permission !== "granted") return;

    const n = new Notification(title, {
      body,
      icon: "/favicon.ico",
      tag: "dozi-message", // collapse duplicate notifications
    });

    // Auto-close after 5 seconds
    setTimeout(() => n.close(), 5000);

    // Focus the tab when clicked
    n.onclick = () => {
      window.focus();
      n.close();
    };
  }, [isSupported, permission]);

  return {
    notify,
    isSupported,
    permission,
    requestPermission,
  };
}
