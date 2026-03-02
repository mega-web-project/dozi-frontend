import { useState, useRef } from "react";
import { X, Plus, Trash2, BarChart3, ImagePlus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PollOptionInput {
  text: string;
  imageUrl?: string;
}

interface CreatePollDialogProps {
  onClose: () => void;
  onCreated: (question: string, options: PollOptionInput[]) => void;
}

export function CreatePollDialog({ onClose, onCreated }: CreatePollDialogProps) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<PollOptionInput[]>([
    { text: "" },
    { text: "" },
  ]);
  const fileInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const canSubmit =
    question.trim().length > 0 &&
    options.filter((o) => o.text.trim() || o.imageUrl).length >= 2;

  const addOption = () => {
    if (options.length < 8) setOptions([...options, { text: "" }]);
  };

  const removeOption = (i: number) => {
    if (options.length > 2) setOptions(options.filter((_, idx) => idx !== i));
  };

  const updateOptionText = (i: number, text: string) => {
    const next = [...options];
    next[i] = { ...next[i], text: text.slice(0, 100) };
    setOptions(next);
  };

  const handleImageSelect = (i: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const next = [...options];
    next[i] = { ...next[i], imageUrl: url };
    setOptions(next);
    e.target.value = "";
  };

  const removeImage = (i: number) => {
    const next = [...options];
    next[i] = { ...next[i], imageUrl: undefined };
    setOptions(next);
  };

  const handleSubmit = () => {
    if (!canSubmit) return;
    onCreated(
      question.trim(),
      options.filter((o) => o.text.trim() || o.imageUrl).map((o) => ({
        text: o.text.trim() || "Option",
        imageUrl: o.imageUrl,
      }))
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-md animate-scale-in overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
              <BarChart3 className="h-4.5 w-4.5 text-primary" />
            </div>
            <h2 className="text-base font-semibold text-foreground">Create Poll</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto scrollbar-thin">
          {/* Question */}
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1.5 block">
              Question
            </label>
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value.slice(0, 200))}
              placeholder="Ask a question..."
              className="w-full px-4 py-2.5 bg-muted rounded-xl text-sm text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 focus:ring-primary/40 transition-all"
              autoFocus
              maxLength={200}
            />
          </div>

          {/* Options */}
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1.5 block">
              Options
            </label>
            <div className="space-y-3">
              {options.map((opt, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-5 w-5 rounded-full border-2 border-muted-foreground/30 flex-shrink-0" />
                    <input
                      value={opt.text}
                      onChange={(e) => updateOptionText(i, e.target.value)}
                      placeholder={`Option ${i + 1}`}
                      className="flex-1 px-3 py-2 bg-muted rounded-lg text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:ring-1 focus:ring-primary/40 transition-all"
                      maxLength={100}
                    />
                    <input
                      ref={(el) => { fileInputRefs.current[i] = el; }}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageSelect(i, e)}
                    />
                    <button
                      onClick={() => fileInputRefs.current[i]?.click()}
                      className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-primary transition-colors"
                      title="Add image"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                    </button>
                    {options.length > 2 && (
                      <button
                        onClick={() => removeOption(i)}
                        className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {opt.imageUrl && (
                    <div className="ml-7 relative inline-block">
                      <img
                        src={opt.imageUrl}
                        alt={opt.text || `Option ${i + 1}`}
                        className="h-20 w-28 object-cover rounded-lg border border-border"
                      />
                      <button
                        onClick={() => removeImage(i)}
                        className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center shadow-sm"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {options.length < 8 && (
              <button
                onClick={addOption}
                className="mt-2 flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                Add option
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-border flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className={cn(
              "px-5 py-2 text-sm font-semibold rounded-lg transition-all",
              canSubmit
                ? "bg-primary text-primary-foreground hover:opacity-90 active:scale-95"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            )}
          >
            Send Poll
          </button>
        </div>
      </div>
    </div>
  );
}
