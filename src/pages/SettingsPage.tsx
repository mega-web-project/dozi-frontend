import { useState, useRef } from "react";
import { ArrowLeft, Camera, Bell, Shield, Lock, HelpCircle, LogOut, ChevronRight, Moon, Sun, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ChatAvatar } from "@/components/chat/Avatar";
import { useTheme } from "@/hooks/use-theme";
import { useAuthStore } from "@/stores/authStore";
import { logoutApi, uploadAvatar } from "@/lib/api";
import { resetPusher } from "@/lib/pusher";
import { useDesktopNotification } from "@/hooks/use-desktop-notification";
import { useToast } from "@/hooks/use-toast";
import {
  RINGTONE_OPTIONS,
  getRingtonePreference,
  playRingtonePreview,
  setRingtonePreference,
  type RingtoneId,
} from "@/lib/ringtone";

const settingsSections = [
  {
    title: "Account",
    items: [
      { icon: Lock, label: "Privacy", desc: "Last seen, profile photo, about" },
      { icon: Shield, label: "Security", desc: "End-to-end encryption, two-step verification" },
      { icon: Moon, label: "Appearance", desc: "Theme, wallpaper, font size" },
    ],
  },
  {
    title: "Notifications",
    items: [
      { icon: Bell, label: "Notifications", desc: "Message, group & call tones" },
    ],
  },
  {
    title: "Support",
    items: [
      { icon: HelpCircle, label: "Help", desc: "Help center, contact us, privacy policy" },
    ],
  },
];

const SettingsPage = () => {
  const navigate = useNavigate();
  const { user, logout, updateUser } = useAuthStore();
  const [name, setName] = useState(user?.name || "You");
  const [status, setStatus] = useState("Hey there! I'm using Dozi Pro");
  const [ringtone, setRingtone] = useState<RingtoneId>(() => getRingtonePreference());
  const [previewingRingtone, setPreviewingRingtone] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const {
    notify: sendDesktopNotification,
    isSupported: isNotificationSupported,
    permission: notificationPermission,
    requestPermission,
  } = useDesktopNotification();


  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    try {
      const { avatar_url } = await uploadAvatar(file);
      updateUser({ avatar: avatar_url });
    } catch (err) {
      console.warn("[Settings] Avatar upload failed:", err);
      // Fallback: use local preview
      const url = URL.createObjectURL(file);
      updateUser({ avatar: url });
    }
  };

  const handleLogout = async () => {
    try {
      await logoutApi();
    } catch (err) {
      console.warn("[Settings] Logout API failed:", err);
    }
    resetPusher();
    logout();
    navigate("/login");
  };

  const handleNotificationClick = async () => {
    if (!isNotificationSupported) {
      toast({
        title: "Notifications unavailable",
        description: "This browser does not support desktop notifications.",
      });
      return;
    }

    if (notificationPermission === "granted") {
      sendDesktopNotification("Dozi Pro", "Desktop notifications are enabled.");
      toast({
        title: "Notifications are on",
        description: "You will get alerts for new messages when this tab is not focused.",
      });
      return;
    }

    if (notificationPermission === "denied") {
      toast({
        title: "Notifications blocked",
        description: "Enable notifications for this site in your browser settings.",
      });
      return;
    }

    const nextPermission = await requestPermission();
    if (nextPermission === "granted") {
      toast({
        title: "Notifications enabled",
        description: "You will now receive desktop alerts for new messages.",
      });
      return;
    }

    toast({
      title: "Notifications not enabled",
      description: "Permission was not granted. You can enable it later from browser settings.",
    });
  };

  const handleRingtoneChange = (next: RingtoneId) => {
    setRingtone(next);
    setRingtonePreference(next);
    toast({
      title: "Ringtone updated",
      description: `Calls will ring with ${RINGTONE_OPTIONS.find((r) => r.id === next)?.label || "the selected tone"}.`,
    });
  };

  const handlePreviewRingtone = async () => {
    if (previewingRingtone) return;
    setPreviewingRingtone(true);
    try {
      await playRingtonePreview(ringtone);
    } finally {
      setTimeout(() => setPreviewingRingtone(false), 500);
    }
  };

  return (
    <div className="flex h-screen bg-background">
      <div className="w-full max-w-2xl mx-auto flex flex-col">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 bg-primary text-primary-foreground">
          <button
            onClick={() => navigate("/")}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-display font-bold">Settings</h1>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin">
          {/* Profile */}
          <div className="px-6 py-6 flex items-center gap-4 border-b border-border bg-card">
            <div className="relative">
              <ChatAvatar name={name} size="lg" avatarUrl={user?.avatar} />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarUpload}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 bg-primary text-primary-foreground rounded-full p-1.5 shadow-lg"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex-1 min-w-0">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="text-lg font-semibold text-foreground bg-transparent outline-none w-full"
              />
              <input
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="text-sm text-muted-foreground bg-transparent outline-none w-full mt-0.5"
              />
            </div>
          </div>

          {/* Settings sections */}
          {settingsSections.map((section) => (
            <div key={section.title} className="mt-2">
              <p className="px-6 py-2 text-xs font-semibold text-primary uppercase tracking-wider">
                {section.title}
              </p>
              <div className="bg-card">
                {section.items.map((item) => {
                  const isAppearance = item.label === "Appearance";
                  const isNotifications = item.label === "Notifications";
                  const notificationStatusText =
                    !isNotificationSupported
                      ? "Unsupported"
                      : notificationPermission === "granted"
                      ? "Enabled"
                      : notificationPermission === "denied"
                      ? "Blocked"
                      : "Disabled";
                  const notificationDesc =
                    !isNotificationSupported
                      ? "Desktop notifications are not available in this browser"
                      : notificationPermission === "granted"
                      ? "Desktop alerts are enabled for new messages"
                      : notificationPermission === "denied"
                      ? "Blocked in browser settings"
                      : "Tap to enable desktop alerts";
                  return (
                    <button
                      key={item.label}
                      onClick={isAppearance ? toggleTheme : isNotifications ? handleNotificationClick : undefined}
                      className="w-full flex items-center gap-4 px-6 py-3.5 hover:bg-muted/50 transition-colors"
                    >
                      {isAppearance ? (
                        theme === "dark" ? <Sun className="h-5 w-5 text-muted-foreground flex-shrink-0" /> : <Moon className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                      ) : (
                        <item.icon className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                      )}
                      <div className="flex-1 text-left min-w-0">
                        <p className="text-sm font-medium text-foreground">{item.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {isAppearance
                            ? `Current: ${theme === "dark" ? "Dark" : "Light"} mode`
                            : isNotifications
                            ? notificationDesc
                            : item.desc}
                        </p>
                      </div>
                      {isAppearance ? (
                        <span className="text-xs text-primary font-medium">{theme === "dark" ? "Dark" : "Light"}</span>
                      ) : isNotifications ? (
                        <span className="text-xs text-primary font-medium">{notificationStatusText}</span>
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="mt-2">
            <p className="px-6 py-2 text-xs font-semibold text-primary uppercase tracking-wider">
              Call Ringtone
            </p>
            <div className="bg-card px-6 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">Incoming Call Tone</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Choose one of 5 generated ringtone styles for incoming calls.
                  </p>
                </div>
                <button
                  onClick={handlePreviewRingtone}
                  disabled={previewingRingtone}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-60 transition-opacity"
                >
                  {previewingRingtone ? "Playing..." : "Preview"}
                </button>
              </div>
              <div className="mt-3">
                <select
                  value={ringtone}
                  onChange={(e) => handleRingtoneChange(e.target.value as RingtoneId)}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {RINGTONE_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label} - {option.description}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Logout */}
          <div className="mt-2 bg-card">
            <button onClick={handleLogout} className="w-full flex items-center gap-4 px-6 py-3.5 hover:bg-muted/50 transition-colors">
              <LogOut className="h-5 w-5 text-destructive flex-shrink-0" />
              <span className="text-sm font-medium text-destructive">Log out</span>
            </button>
          </div>

          <div className="text-center py-6 space-y-1">
            <div className="flex items-center justify-center gap-1.5 text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs font-medium">Dozi Pro v1.0</span>
            </div>
            <p className="text-[11px] text-muted-foreground/70">Where work conversations feel effortless.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
