import { useState, useEffect, useRef, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { useNavigate } from "react-router-dom";
import {
  fetchNewsPosts,
  createNewsPost,
  addComment,
  normalizeNewsPoll,
  voteOnNewsPoll,
  deleteNewsPost,
  type NewsPost,
} from "@/lib/news-api";
import { useNewsChannel } from "@/hooks/use-news-channel";
import { ChatAvatar } from "@/components/chat/Avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  ImagePlus,
  BarChart3,
  Send,
  Trash2,
  X,
  MessageCircle,
  Plus,
  Megaphone,
  Smile,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

const sortPostsByNewest = (posts: NewsPost[]) =>
  [...posts].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

const dedupePosts = (posts: NewsPost[]) => {
  const map = new Map<string, NewsPost>();
  posts.forEach((post) => map.set(post.id, post));
  return sortPostsByNewest(Array.from(map.values()));
};

const isUnknownName = (name?: string) =>
  !name || name.trim().length === 0 || name.trim().toLowerCase() === "unknown";

const normalizeCommentText = (value?: string) => (value || "").trim().toLowerCase();

const areCommentsEquivalent = (a: any, b: any) => {
  const aId = a?.id?.toString?.() ?? "";
  const bId = b?.id?.toString?.() ?? "";
  if (aId && bId && aId === bId) return true;

  const aAuthor = a?.author?.id?.toString?.() ?? "";
  const bAuthor = b?.author?.id?.toString?.() ?? "";
  const aText = normalizeCommentText(a?.content);
  const bText = normalizeCommentText(b?.content);
  if (!aAuthor || !bAuthor || !aText || !bText) return false;
  if (aAuthor !== bAuthor || aText !== bText) return false;

  const aTime = new Date(a?.created_at || 0).getTime();
  const bTime = new Date(b?.created_at || 0).getTime();
  if (!Number.isFinite(aTime) || !Number.isFinite(bTime)) return false;

  // Treat same author+text within 45s as the same comment (optimistic/API/realtime copies).
  return Math.abs(aTime - bTime) <= 45_000;
};

const dedupeComments = (items: any[]) => {
  const result: any[] = [];
  for (const item of items) {
    const existingIndex = result.findIndex((r) => areCommentsEquivalent(r, item));
    if (existingIndex === -1) {
      result.push(item);
    } else {
      result[existingIndex] = { ...result[existingIndex], ...item };
    }
  }
  return result.sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
};

const COMMENT_EMOJIS = [
  "😀", "😁", "😂", "🤣", "😊", "😍", "😘", "😎", "🤩", "🥳",
  "🔥", "✨", "💯", "✅", "👍", "👏", "🙌", "🙏", "🤝", "👀",
  "❤️", "💙", "💚", "💛", "💜", "🖤", "💔", "🎉", "🎊", "🥰",
  "😢", "😭", "😡", "🤔", "🤯", "😴", "🤗", "😅", "😇", "🤤",
];
const EMOJI_ONLY_REGEX = /^[\p{Extended_Pictographic}\p{Emoji_Presentation}\u200d\ufe0f\s]+$/u;

const getEmojiOnlyCount = (text?: string) => {
  const value = (text || "").trim();
  if (!value) return 0;
  if (!EMOJI_ONLY_REGEX.test(value)) return 0;
  const emojiCount =
    value.match(/[\p{Extended_Pictographic}\p{Emoji_Presentation}]/gu)?.length || 0;
  return emojiCount;
};

const getEmojiTextClass = (text?: string) => {
  const count = getEmojiOnlyCount(text);
  if (count === 1) return "text-5xl leading-none";
  if (count === 2) return "text-4xl leading-none";
  if (count === 3) return "text-3xl leading-tight";
  if (count >= 4 && count <= 6) return "text-2xl leading-tight";
  return "text-xs whitespace-pre-wrap break-words";
};

const NewsPage = () => {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const { toast } = useToast();
  const canPost = user?.role === "admin" || user?.role === "hr";

  const [posts, setPosts] = useState<NewsPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [votingPostIds, setVotingPostIds] = useState<Set<string>>(new Set());
  const [lockedVotedPostIds, setLockedVotedPostIds] = useState<Set<string>>(new Set());

  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [showPollForm, setShowPollForm] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [posting, setPosting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);



  const loadPosts = async () => {
    setLoading(true);
    try {
      const data = await fetchNewsPosts();
      setPosts(dedupePosts(Array.isArray(data) ? data : []));
    } catch (err) {
      console.error("[News] Failed to load posts:", err);
      toast({ title: "Failed to load news", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts();
  }, []);

  useNewsChannel({
    onNewPost: useCallback((post: NewsPost) => {
      setPosts((prev) => dedupePosts([post, ...prev]));
    }, []),
    onDeletePost: useCallback((postId: string) => {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    }, []),
    onNewComment: useCallback((data) => {
      const targetPostId = data?.post_id?.toString?.() ?? "";
      console.log("[NewsRealtime] onNewComment handler", { targetPostId, data });
      const isMyComment =
        data?.comment?.author?.id?.toString?.() === user?.id?.toString() ||
        data?.comment?.user_id?.toString?.() === user?.id?.toString();
      const normalizedIncomingComment = {
        ...data.comment,
        author:
          data?.comment?.author?.name && !isUnknownName(data?.comment?.author?.name)
            ? data.comment.author
            : isMyComment
            ? {
                id: user?.id?.toString() || data?.comment?.author?.id || "",
                name: user?.name || "You",
                avatar: user?.avatar || undefined,
              }
            : (data?.comment?.author || { id: "", name: "Unknown" }),
      };

      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== targetPostId) return p;
          const mergedComments = dedupeComments([...p.comments, normalizedIncomingComment]);
          if (mergedComments.length === p.comments.length) return p;
          console.log("[NewsRealtime] comment merged into post", {
            postId: p.id,
            commentId: normalizedIncomingComment.id,
          });
          return { ...p, comments: mergedComments };
        })
      );
    }, [user?.avatar, user?.id, user?.name]),
    onPollVote: useCallback((data) => {
      const rawPoll = data?.poll ?? data?.data?.poll ?? (data?.data?.options ? data.data : data?.options ? data : null);
      const targetPostId =
        data?.post_id?.toString?.() ??
        data?.news_id?.toString?.() ??
        rawPoll?.news_id?.toString?.() ??
        "";

      if (rawPoll && targetPostId) {
        const normalizedPoll = normalizeNewsPoll(rawPoll);
        setPosts((prev) =>
          prev.map((p) => (p.id?.toString() === targetPostId ? { ...p, poll: normalizedPoll } : p))
        );
        return;
      }

      const fallbackPostId = data?.post_id?.toString?.() ?? "";
      const targetOptionId = data?.option_id?.toString?.() ?? "";
      const targetUserId = data?.user_id?.toString?.() ?? "";
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id?.toString() !== fallbackPostId || !p.poll) return p;
          return {
            ...p,
            poll: {
              ...p.poll,
              options: p.poll.options.map((o) =>
                o.id?.toString() === targetOptionId &&
                !o.votes.map((v) => v?.toString?.() ?? String(v)).includes(targetUserId)
                  ? { ...o, votes: [...o.votes, targetUserId] }
                  : o
              ),
            },
          };
        })
      );
    }, []),
  });

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImages([file]);
    const reader = new FileReader();
    reader.onload = () => setImagePreviews([reader.result as string]);
    reader.readAsDataURL(file);
  };

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
    setImagePreviews((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePost = async () => {
    if (!content.trim() && images.length === 0 && !showPollForm) return;

    setPosting(true);
    try {
      const poll =
        showPollForm &&
        pollQuestion.trim() &&
        pollOptions.filter((o) => o.trim()).length >= 2
          ? { question: pollQuestion, options: pollOptions.filter((o) => o.trim()) }
          : undefined;

      const newPost = await createNewsPost({
         title: content.trim().substring(0, 100), 
        content: content.trim(),
        images: images.length > 0 ? images : undefined,
        poll,
      });

      setPosts((prev) => dedupePosts([newPost, ...prev]));
      resetComposer();
      toast({ title: "Announcement published" });
    } catch (err) {
      console.error("[News] Failed to publish:", err);
      toast({ title: "Failed to publish", variant: "destructive" });
    } finally {
      setPosting(false);
    }
  };

  const resetComposer = () => {
    setTitle("");
    setContent("");
    setImages([]);
    setImagePreviews([]);
    setShowPollForm(false);
    setPollQuestion("");
    setPollOptions(["", ""]);
    setShowComposer(false);
  };

  const handleDelete = async (postId: string) => {
    try {
      await deleteNewsPost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      toast({ title: "Post deleted" });
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    }
  };

  const handleVote = async (postId: string, optionId: string) => {
    if (!user?.id) return;
    if (votingPostIds.has(postId) || lockedVotedPostIds.has(postId)) return;
    const me = user.id.toString();
    setVotingPostIds((prev) => new Set(prev).add(postId));

    try {
      const updatedPoll = await voteOnNewsPoll(postId, optionId);
      setLockedVotedPostIds((prev) => new Set(prev).add(postId));
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id?.toString() !== postId?.toString() || !p.poll) return p;

          if (updatedPoll) {
            // API returns count-based poll; normalize and ensure my own vote is reflected immediately.
            const withMyVote = {
              ...updatedPoll,
              options: updatedPoll.options.map((o) =>
                o.id?.toString() === optionId?.toString() &&
                !o.votes.map((v) => v?.toString?.() ?? String(v)).includes(me)
                  ? { ...o, votes: [...o.votes, me] }
                  : o
              ),
            };
            return { ...p, poll: withMyVote };
          }

          return {
            ...p,
            poll: {
              ...p.poll,
              options: p.poll.options.map((o) => {
                const alreadyVoted = o.votes.map((v) => v?.toString?.() ?? String(v)).includes(me);
                if (o.id?.toString() !== optionId?.toString() || alreadyVoted) return o;
                return { ...o, votes: [...o.votes, me] };
              }),
            },
          };
        })
      );
    } catch (err: any) {
      const message = String(err?.response?.data?.message || "");
      if (message.toLowerCase().includes("already voted")) {
        setLockedVotedPostIds((prev) => new Set(prev).add(postId));
        toast({ title: "You have already voted" });
      } else {
        toast({ title: "Failed to vote", variant: "destructive" });
      }
    } finally {
      setVotingPostIds((prev) => {
        const next = new Set(prev);
        next.delete(postId);
        return next;
      });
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
            <Megaphone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-foreground">News & Announcements</h1>
            <p className="text-xs text-muted-foreground">Company updates, notices, and team communication</p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl space-y-4 p-4">
          <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Communication Hub</p>
                <p className="text-xs text-muted-foreground">
                  Stay aligned with organization-wide announcements and realtime discussion.
                </p>
              </div>
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                Live
              </span>
            </div>
          </div>
          {canPost && !showComposer && (
            <Button
              onClick={() => setShowComposer(true)}
              className="w-full gap-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" />
              New Announcement
            </Button>
          )}

          {canPost && showComposer && (
            <div className="space-y-3 rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-foreground">New Post</span>
                <Button variant="ghost" size="icon" onClick={resetComposer}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <Input
                placeholder="Title..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bg-background"
              />
              <Textarea
                placeholder="Write your announcement..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="min-h-[100px] resize-none border-border bg-background"
              />

              {imagePreviews.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {imagePreviews.map((src, i) => (
                    <div
                      key={i}
                      className="relative h-20 w-20 overflow-hidden rounded-lg border border-border"
                    >
                      <img src={src} alt="" className="h-full w-full object-cover" />
                      <button
                        onClick={() => removeImage(i)}
                        className="absolute right-0.5 top-0.5 rounded-full bg-destructive p-0.5 text-destructive-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {showPollForm && (
                <div className="space-y-2 rounded-lg border border-border bg-muted/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                      <BarChart3 className="h-3.5 w-3.5" />
                      Poll
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => setShowPollForm(false)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                  <Input
                    placeholder="Ask a question..."
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    className="bg-background"
                  />
                  {pollOptions.map((opt, i) => (
                    <div key={i} className="flex gap-2">
                      <Input
                        placeholder={`Option ${i + 1}`}
                        value={opt}
                        onChange={(e) => {
                          const copy = [...pollOptions];
                          copy[i] = e.target.value;
                          setPollOptions(copy);
                        }}
                        className="bg-background"
                      />
                      {pollOptions.length > 2 && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 shrink-0"
                          onClick={() =>
                            setPollOptions((prev) => prev.filter((_, j) => j !== i))
                          }
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  ))}
                  {pollOptions.length < 6 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPollOptions((prev) => [...prev, ""])}
                      className="text-xs"
                    >
                      + Add Option
                    </Button>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <div className="flex gap-1">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handleImageSelect}
                  />
                  <Button variant="ghost" size="icon" onClick={() => fileRef.current?.click()}>
                    <ImagePlus className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  {!showPollForm && (
                    <Button variant="ghost" size="icon" onClick={() => setShowPollForm(true)}>
                      <BarChart3 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  )}
                </div>
                <Button onClick={handlePost} disabled={posting} className="gap-2">
                  <Send className="h-4 w-4" />
                  {posting ? "Posting..." : "Publish"}
                </Button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border border-border/70 bg-card py-12">
              <div className="flex justify-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            </div>
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-border/70 bg-card py-16 text-center text-muted-foreground">
              <Megaphone className="mx-auto mb-3 h-12 w-12 opacity-30" />
              <p className="text-sm">No announcements yet</p>
            </div>
          ) : (
            posts.map((post) => (
              <NewsPostCard
                key={post.id}
                post={post}
                currentUserId={user?.id}
                isVoting={votingPostIds.has(post.id)}
                hasVotedLocked={lockedVotedPostIds.has(post.id)}
                canDelete={canPost || post.author?.id === user?.id}
                onDelete={handleDelete}
                onVote={handleVote}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
};

function NewsPostCard({
  post,
  currentUserId,
  isVoting = false,
  hasVotedLocked = false,
  canDelete,
  onDelete,
  onVote,
}: {
  post: NewsPost;
  currentUserId?: string;
  isVoting?: boolean;
  hasVotedLocked?: boolean;
  canDelete: boolean;
  onDelete: (id: string) => void;
  onVote: (postId: string, optionId: string) => void;
}) {
  const { toast } = useToast();
  const currentUser = useAuthStore((s) => s.user);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [comments, setComments] = useState(post.comments || []);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const incoming = post.comments || [];
    setComments((prev) => {
      const map = new Map<string, any>();
      prev.forEach((c) => map.set(c.id, c));
      incoming.forEach((c) => map.set(c.id, { ...map.get(c.id), ...c }));
      return dedupeComments(Array.from(map.values()));
    });
  }, [post.comments]);

  const handleComment = async () => {
    if (!commentText.trim()) return;
    const content = commentText.trim();
    const optimisticId = `tmp-${Date.now()}`;
    const optimisticComment = {
      id: optimisticId,
      content,
      created_at: new Date().toISOString(),
      author: {
        id: currentUser?.id?.toString() || currentUserId || "",
        name: currentUser?.name || "You",
        avatar: currentUser?.avatar || undefined,
      },
    };

    setComments((prev) => [...prev, optimisticComment]);
    setCommentText("");
    setShowEmojiPicker(false);
    setSubmitting(true);
    try {
      const comment = await addComment(post.id, content);
      setComments((prev) => {
        const withoutOptimistic = prev.filter((c) => c.id !== optimisticId);
        if (withoutOptimistic.some((c) => c.id === comment.id)) return withoutOptimistic;
        const isKnownAuthor =
          comment?.author?.name && !isUnknownName(comment?.author?.name);
        const normalized = {
          ...comment,
          author:
            isKnownAuthor
              ? comment.author
              : {
                  id: currentUser?.id?.toString() || currentUserId || "",
                  name: currentUser?.name || "You",
                  avatar: currentUser?.avatar || undefined,
                },
        };
        return dedupeComments([...withoutOptimistic, normalized]);
      });
    } catch {
      setComments((prev) => prev.filter((c) => c.id !== optimisticId));
      toast({ title: "Failed to comment", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmojiSelect = (emoji: string) => {
    setCommentText((prev) => `${prev}${emoji}`);
  };

  const totalVotes = post.poll
    ? post.poll.options.reduce((sum, option) => sum + option.votes.length, 0)
    : 0;
  const myId = currentUserId?.toString() || "";
  const myVote = post.poll
    ? post.poll.options.find((option) =>
        option.votes.map((v) => v?.toString?.() ?? String(v)).includes(myId)
      )
    : null;
  const hasVoted = Boolean(myVote) || Boolean(hasVotedLocked);
  const authorName = post.author?.name || "Unknown";
  const authorAvatar = post.author?.avatar;
  const authorRole = post.author?.role;

  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
      <div className="flex items-center gap-3 px-4 pb-2 pt-4">
        <ChatAvatar name={authorName} avatarUrl={authorAvatar} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{authorName}</p>
          <div className="flex items-center gap-2">
            {authorRole && (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium uppercase",
                  authorRole === "admin"
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {authorRole}
              </span>
            )}
            <span className="text-[11px] text-muted-foreground">
              {format(new Date(post.created_at), "MMM d, yyyy - h:mm a")}
            </span>
          </div>
        </div>
        {canDelete && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => onDelete(post.id)}
          >
            <Trash2 className="h-4 w-4 text-muted-foreground" />
          </Button>
        )}
      </div>

      {post.content && (
        <p className="whitespace-pre-wrap px-4 pb-3 text-sm leading-relaxed text-foreground">
          {post.content}
        </p>
      )}

      {post.images && post.images.length > 0 && (
        <div className={cn("grid gap-1", post.images.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
          {post.images.map((src, i) => (
            <img key={i} src={src} alt="" className="max-h-64 w-full object-cover" />
          ))}
        </div>
      )}

      {post.poll && (
        <div className="border-t border-border px-4 py-3">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <BarChart3 className="h-4 w-4 text-primary" />
            {post.poll.question}
          </p>
          <div className="space-y-1.5">
            {post.poll.options.map((option) => {
              const percentage =
                totalVotes > 0 ? Math.round((option.votes.length / totalVotes) * 100) : 0;
              const isSelected = option.id === myVote?.id;
              return (
                <button
                  key={option.id}
                  onClick={() => !hasVoted && !isVoting && onVote(post.id, option.id)}
                  className={cn(
                    "w-full rounded-lg border border-border/70 px-3 py-2 text-left text-sm transition-all",
                    hasVoted || isVoting ? "cursor-default opacity-90" : "hover:bg-muted/60",
                    "bg-muted/30"
                  )}
                  disabled={hasVoted || isVoting}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("truncate", isSelected && "font-semibold text-primary")}>
                      {option.text}
                    </span>
                    <span className="tabular-nums text-[11px] text-muted-foreground">
                      {percentage}%
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        isSelected ? "bg-primary" : "bg-primary/45"
                      )}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>

                  <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{option.votes.length} vote{option.votes.length !== 1 ? "s" : ""}</span>
                    {isSelected && <span className="font-medium text-primary">Your vote</span>}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground/60">
            {totalVotes} vote{totalVotes !== 1 ? "s" : ""}
          </p>
        </div>
      )}

      <div className="border-t border-border">
        <button
          onClick={() => setShowComments(!showComments)}
          className="flex w-full items-center gap-2 px-4 py-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <MessageCircle className="h-4 w-4" />
          {comments.length} Comment{comments.length !== 1 ? "s" : ""}
        </button>

        {showComments && (
          <div className="space-y-3 px-4 pb-4">
            {comments.map((c) => (
              <div key={c.id} className="flex gap-2">
                {(() => {
                  const isMine =
                    c.author?.id?.toString?.() === currentUser?.id?.toString();
                  const displayName =
                    !isUnknownName(c.author?.name)
                      ? c.author?.name
                      : isMine
                      ? currentUser?.name || "You"
                      : "Unknown";
                  const displayAvatar =
                    c.author?.avatar || (isMine ? currentUser?.avatar : undefined);
                  return (
                    <>
                <ChatAvatar
                  name={displayName}
                  avatarUrl={displayAvatar}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="inline-block max-w-[85%] rounded-lg bg-muted/50 px-3 py-2">
                    <p className="text-xs font-semibold text-foreground">
                      {displayName}
                    </p>
                    <p
                      className={cn("text-foreground/80", getEmojiTextClass(c.content))}
                    >
                      {c.content}
                    </p>
                  </div>
                  <span className="ml-2 text-[10px] text-muted-foreground">
                    {format(new Date(c.created_at), "MMM d - h:mm a")}
                  </span>
                </div>
                    </>
                  );
                })()}
              </div>
            ))}

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  placeholder="Write a comment..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleComment();
                    }
                  }}
                  className="bg-background pr-9 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  title="Add emoji"
                >
                  <Smile className="h-4 w-4" />
                </button>

                {showEmojiPicker && (
                  <div className="absolute bottom-11 right-0 z-10 grid max-h-40 grid-cols-8 gap-1 overflow-y-auto rounded-lg border border-border bg-card p-2 shadow-md">
                    {COMMENT_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handleEmojiSelect(emoji)}
                        className="rounded p-1 text-base hover:bg-muted"
                        title={emoji}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <Button
                size="icon"
                onClick={handleComment}
                disabled={submitting || !commentText.trim()}
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default NewsPage;
