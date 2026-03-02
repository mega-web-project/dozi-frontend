import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Lightbulb, Send, ShieldCheck, UserRoundX, Inbox, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuthStore } from "@/stores/authStore";
import {
  createSuggestion,
  fetchMySuggestions,
  fetchSuggestions,
  updateSuggestionStatus,
  type SuggestionItem,
} from "@/lib/api";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

function statusBadgeClass(status?: string) {
  const value = String(status || "new").toLowerCase();
  if (value === "resolved") return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  if (value === "reviewed") return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
  return "bg-sky-500/15 text-sky-700 dark:text-sky-300";
}

export default function SuggestionPortalPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const user = useAuthStore((s) => s.user);
  const canModerate = ["hr", "admin", "super_admin"].includes(String(user?.role || ""));

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [mySuggestions, setMySuggestions] = useState<SuggestionItem[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const load = async () => {
      try {
        const mine = await fetchMySuggestions();
        setMySuggestions(mine);
      } catch {
        // optional feed for normal users; ignore hard failure
      }

      if (canModerate) {
        try {
          const items = await fetchSuggestions();
          setSuggestions(items);
        } catch {
          toast({ title: "Failed to load suggestions", variant: "destructive" });
        }
      }
      setLoading(false);
    };
    void load();
  }, [canModerate, toast]);

  const sortedSuggestions = useMemo(
    () =>
      [...suggestions].sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      ),
    [suggestions]
  );

  const handleSubmit = async () => {
    if (!title.trim() || !body.trim()) return;
    setSubmitting(true);
    try {
      const created = await createSuggestion({
        title: title.trim(),
        body: body.trim(),
      });
      setTitle("");
      setBody("");
      toast({ title: "Suggestion sent anonymously to HR" });
      setMySuggestions((prev) => [created, ...prev]);
      if (canModerate) {
        setSuggestions((prev) => [created, ...prev]);
      }
    } catch {
      toast({ title: "Failed to send suggestion", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (
    suggestionId: string,
    status: "new" | "reviewed" | "resolved"
  ) => {
    setUpdatingId(suggestionId);
    try {
      const updated = await updateSuggestionStatus(suggestionId, status);
      setSuggestions((prev) => prev.map((s) => (s.id === suggestionId ? updated : s)));
      setMySuggestions((prev) => prev.map((s) => (s.id === suggestionId ? updated : s)));
      toast({ title: "Suggestion status updated" });
    } catch {
      toast({ title: "Failed to update status", variant: "destructive" });
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="flex h-screen flex-col bg-gradient-to-b from-background via-background to-muted/30">
      <header className="sticky top-0 z-10 border-b border-border/70 bg-card/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Lightbulb className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-foreground">Suggestion Portal</h1>
            <p className="text-xs text-muted-foreground">Anonymous channel to HR</p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-5xl gap-4 p-4 md:grid-cols-5">
          <section className="space-y-4 md:col-span-3">
            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">Submit A Suggestion</p>
                  <p className="text-xs text-muted-foreground">
                    Share ideas, concerns, or improvements confidentially.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Anonymous
                </span>
              </div>

              <div className="space-y-3">
                <Input
                  placeholder="Suggestion title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <Textarea
                  placeholder="Describe your suggestion in clear detail..."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="min-h-[160px] resize-none"
                />
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-muted-foreground">
                    Your identity will not be shown in the HR inbox.
                  </p>
                  <Button
                    onClick={handleSubmit}
                    disabled={submitting || !title.trim() || !body.trim()}
                    className="gap-2"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? "Sending..." : "Send Suggestion"}
                  </Button>
                </div>
              </div>
            </div>

            {canModerate && (
              <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Inbox className="h-4.5 w-4.5 text-primary" />
                    <h2 className="text-sm font-semibold text-foreground">HR Inbox</h2>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {sortedSuggestions.length} total
                  </span>
                </div>

                {loading ? (
                  <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
                    Loading suggestions...
                  </div>
                ) : sortedSuggestions.length === 0 ? (
                  <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
                    No suggestions yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {sortedSuggestions.map((item) => (
                      <div key={item.id} className="rounded-xl border border-border/80 bg-background/80 p-4">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-foreground">{item.title}</p>
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide",
                              statusBadgeClass(item.status)
                            )}
                          >
                            {item.status || "new"}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                          {item.body}
                        </p>
                        <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <UserRoundX className="h-3.5 w-3.5" />
                            Anonymous Sender
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock3 className="h-3.5 w-3.5" />
                            {item.created_at
                              ? format(new Date(item.created_at), "MMM d, yyyy - h:mm a")
                              : ""}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                          {(["new", "reviewed", "resolved"] as const).map((status) => (
                            <Button
                              key={status}
                              variant={item.status === status ? "default" : "outline"}
                              size="sm"
                              disabled={updatingId === item.id || item.status === status}
                              onClick={() => handleStatusUpdate(item.id, status)}
                              className="h-7 px-2.5 text-[11px]"
                            >
                              {status}
                            </Button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <aside className="space-y-4 md:col-span-2">
            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
              <p className="text-sm font-semibold text-foreground">How It Works</p>
              <div className="mt-3 space-y-2 text-xs text-muted-foreground">
                <p>1. Enter title and details of your suggestion.</p>
                <p>2. Submit anonymously to the HR team.</p>
                <p>3. HR reviews and updates status internally.</p>
              </div>
            </div>
            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
              <p className="text-sm font-semibold text-foreground">Privacy</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                This portal is designed to keep suggestion authors anonymous in HR listings.
                Share openly and constructively.
              </p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
              <p className="text-sm font-semibold text-foreground">My Suggestions</p>
              <div className="mt-3 space-y-2">
                {loading ? (
                  <p className="text-xs text-muted-foreground">Loading...</p>
                ) : mySuggestions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No submissions yet.</p>
                ) : (
                  mySuggestions.slice(0, 6).map((item) => (
                    <div key={item.id} className="rounded-lg border border-border/70 p-2.5">
                      <p className="truncate text-xs font-medium text-foreground">{item.title}</p>
                      <div className="mt-1 flex items-center justify-between text-[10px]">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 font-semibold uppercase tracking-wide",
                            statusBadgeClass(item.status)
                          )}
                        >
                          {item.status || "new"}
                        </span>
                        <span className="text-muted-foreground">
                          {item.created_at ? format(new Date(item.created_at), "MMM d") : ""}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
