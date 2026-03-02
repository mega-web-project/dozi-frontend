import { useEffect, useRef } from "react";
import { getPusher } from "@/lib/pusher";
import { normalizeNewsComment, normalizeNewsPost, type NewsPost, type NewsComment } from "@/lib/news-api";

interface NewsChannelCallbacks {
  onNewPost: (post: NewsPost) => void;
  onDeletePost: (postId: string) => void;
  onNewComment: (data: { post_id: string; comment: NewsComment }) => void;
  onPollVote: (data: any) => void;
}

export function useNewsChannel(callbacks: NewsChannelCallbacks) {
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  useEffect(() => {
    const pusher = getPusher();
    const channel = pusher.subscribe("news");
    console.log("[NewsRealtime] subscribed to channel: news");
    channel.bind_global((eventName: string, data: any) => {
      console.log("[NewsRealtime] global event", { eventName, data });
    });

    const handlePostEvent = (data: { post?: any; data?: any; news?: any }) => {
      console.log("[NewsRealtime] post event received", data);
      const rawPost = data?.post ?? data?.news ?? data?.data ?? data;
      cbRef.current.onNewPost(normalizeNewsPost(rawPost));
    };

    ["news.posted", "news.created", "NewsCreated", "App\\Events\\NewsCreated"].forEach(
      (eventName) => {
        channel.bind(eventName, handlePostEvent);
      }
    );

    channel.bind("news.deleted", (data: { post_id: string }) => {
      cbRef.current.onDeletePost(data.post_id);
    });

    const handleCommentEvent = (data: {
      post_id?: string;
      news_id?: string;
      comment?: any;
      data?: any;
      user?: any;
    }) => {
      console.log("[NewsRealtime] comment event received", data);
      const candidate = data?.comment ?? data?.data?.comment ?? data?.data ?? data;
      const rawComment =
        candidate && typeof candidate === "object"
          ? {
              ...candidate,
              user: candidate?.user ?? data?.user ?? data?.data?.user ?? undefined,
              author: candidate?.author ?? data?.author ?? data?.data?.author ?? undefined,
            }
          : candidate;
      const postId =
        data?.post_id ??
        data?.news_id ??
        data?.data?.post_id ??
        data?.data?.news_id ??
        rawComment?.post_id ??
        rawComment?.news_id ??
        rawComment?.news?.id ??
        "";

      if (!postId) {
        console.warn("[NewsRealtime] comment dropped: missing post/news id", data);
        return;
      }

      cbRef.current.onNewComment({
        post_id: String(postId),
        comment: normalizeNewsComment(rawComment),
      });
    };

    [
      "news.commented",
      "news.comment.added",
      "comment.added",
      "CommentAdded",
      "App\\Events\\CommentAdded",
      ".App\\Events\\CommentAdded",
      "\\App\\Events\\CommentAdded",
    ].forEach((eventName) => {
      channel.bind(eventName, handleCommentEvent);
    });

    ["news.poll.voted", "poll.voted", "PollVoted", "App\\Events\\PollVoted"].forEach(
      (eventName) => {
        channel.bind(eventName, (data: any) => {
          console.log("[NewsRealtime] poll event received", { eventName, data });
          cbRef.current.onPollVote(data);
        });
      }
    );

    return () => {
      console.log("[NewsRealtime] unsubscribing from channel: news");
      channel.unbind_all();
      pusher.unsubscribe("news");
    };
  }, []);
}
