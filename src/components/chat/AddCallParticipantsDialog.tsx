import { useMemo, useState } from "react";
import { Check, Loader2, Search, UserPlus, X } from "lucide-react";
import { ChatAvatar } from "./Avatar";
import { cn } from "@/lib/utils";

interface UserOption {
  id: string;
  name: string;
  avatar?: string;
}

interface AddCallParticipantsDialogProps {
  users: UserOption[];
  loading?: boolean;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (userIds: string[]) => void | Promise<void>;
}

export function AddCallParticipantsDialog({
  users,
  loading = false,
  submitting = false,
  onClose,
  onSubmit,
}: AddCallParticipantsDialogProps) {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.name.toLowerCase().includes(q));
  }, [search, users]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = () => {
    if (selectedIds.length === 0 || submitting) return;
    onSubmit(selectedIds);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold text-foreground">Add Participants</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Close add participants"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people..."
              className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
        </div>

        <div className="max-h-[360px] overflow-y-auto scrollbar-thin py-2">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">No users available to add</p>
          ) : (
            filteredUsers.map((user) => {
              const selected = selectedIds.includes(user.id);
              return (
                <button
                  key={user.id}
                  onClick={() => toggleSelect(user.id)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/60 transition-colors"
                >
                  <ChatAvatar name={user.name} avatarUrl={user.avatar} size="sm" />
                  <span className="flex-1 truncate text-sm font-medium text-foreground">{user.name}</span>
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors",
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/35"
                    )}
                  >
                    {selected && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <p className="text-xs text-muted-foreground">{selectedIds.length} selected</p>
          <button
            onClick={handleSubmit}
            disabled={selectedIds.length === 0 || submitting}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors",
              selectedIds.length > 0 && !submitting
                ? "bg-primary text-primary-foreground hover:opacity-90"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            )}
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Invite to Call
          </button>
        </div>
      </div>
    </div>
  );
}
