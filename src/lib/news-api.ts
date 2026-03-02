import api from "@/lib/axios";
import type { AxiosError } from "axios";

export interface NewsPost {
  id: string;
  author: {
    id: string;
    name: string;
    avatar?: string;
    role?: string;
  };
  content: string;
  images?: string[];
  poll?: {
    id: string;
    question: string;
    options: {
      id: string;
      text: string;
      votes: string[];
    }[];
  };
  comments: NewsComment[];
  created_at: string;
}

export interface NormalizedNewsPoll {
  id: string;
  question: string;
  options: {
    id: string;
    text: string;
    votes: string[];
  }[];
}

export interface NewsComment {
  id: string;
  author: {
    id: string;
    name: string;
    avatar?: string;
  };
  content: string;
  created_at: string;
}

function toStringOrEmpty(value: unknown): string {
  if (value == null) return "";
  return String(value);
}

function pickImageUrl(item: any): string | undefined {
  if (typeof item === "string" && item.trim().length > 0) return item.trim();
  if (!item || typeof item !== "object") return undefined;
  const candidates = [
    item.url,
    item.file_url,
    item.image_url,
    item.path,
    item.src,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length > 0) return c.trim();
  }
  return undefined;
}

function extractImages(raw: any): string[] {
  const singleImage = pickImageUrl(raw?.image);
  if (singleImage) return [singleImage];

  const sources = [raw?.images, raw?.media, raw?.attachments, raw?.files];
  for (const source of sources) {
    if (!Array.isArray(source)) continue;
    const urls = source.map((x) => pickImageUrl(x)).filter((x): x is string => Boolean(x));
    if (urls.length > 0) return urls;
  }
  return [];
}

export function normalizeNewsComment(raw: any): NewsComment {
  const source =
    raw && typeof raw === "object" && raw.comment && typeof raw.comment === "object"
      ? raw.comment
      : raw;

  const topLevel = raw && typeof raw === "object" ? raw : {};
  const base = source && typeof source === "object" ? source : {};
  const contentValue =
    typeof raw === "string"
      ? raw
      : base?.content ??
        (typeof base?.comment === "string" ? base.comment : undefined) ??
        topLevel?.content ??
        (typeof topLevel?.comment === "string" ? topLevel.comment : undefined) ??
        base?.body ??
        topLevel?.body ??
        "";

  return {
    id:
      toStringOrEmpty(base?.id ?? topLevel?.id ?? base?.comment_id ?? topLevel?.comment_id) ||
      `comment-${Date.now()}`,
    author: {
      id: toStringOrEmpty(
        base?.author?.id ??
          base?.user?.id ??
          topLevel?.author?.id ??
          topLevel?.user?.id ??
          base?.user_id ??
          topLevel?.user_id
      ),
      name:
        base?.author?.name ??
        base?.user?.name ??
        topLevel?.author?.name ??
        topLevel?.user?.name ??
        "Unknown",
      avatar:
        base?.author?.avatar ??
        base?.user?.avatar ??
        topLevel?.author?.avatar ??
        topLevel?.user?.avatar ??
        undefined,
    },
    content: contentValue,
    created_at:
      base?.created_at ??
      topLevel?.created_at ??
      base?.createdAt ??
      topLevel?.createdAt ??
      new Date().toISOString(),
  };
}

export function normalizeNewsPost(raw: any): NewsPost {
  const normalizeVoteIds = (votes: unknown): string[] => {
    if (!Array.isArray(votes)) return [];
    return votes
      .map((v: any) => {
        if (v == null) return "";
        if (typeof v === "string" || typeof v === "number") return String(v);
        return String(v.user_id ?? v.id ?? "");
      })
      .filter((v: string) => v.length > 0);
  };

  return {
    id: toStringOrEmpty(raw?.id) || `post-${Date.now()}`,
    author: {
      id: toStringOrEmpty(raw?.author?.id ?? raw?.user?.id ?? raw?.user_id),
      name: raw?.author?.name || raw?.user?.name || "Unknown",
      avatar: raw?.author?.avatar || raw?.user?.avatar || undefined,
      role: raw?.author?.role || raw?.user?.role || undefined,
    },
    content: raw?.content || raw?.body || raw?.title || "",
    images: extractImages(raw),
    poll: raw?.poll ? normalizeNewsPoll(raw.poll) : undefined,
    comments: Array.isArray(raw?.comments) ? raw.comments.map(normalizeNewsComment) : [],
    created_at: raw?.created_at || raw?.createdAt || new Date().toISOString(),
  };
}

export function normalizeNewsPoll(raw: any): NormalizedNewsPoll {
  const normalizeVoteIds = (votes: unknown, optionId: string): string[] => {
    if (typeof votes === "number" && Number.isFinite(votes) && votes > 0) {
      return Array.from({ length: votes }, (_, i) => `count-${optionId}-${i}`);
    }
    if (!Array.isArray(votes)) return [];
    return votes
      .map((v: any) => {
        if (v == null) return "";
        if (typeof v === "string" || typeof v === "number") return String(v);
        return String(v.user_id ?? v.id ?? "");
      })
      .filter((v: string) => v.length > 0);
  };

  const pollId = toStringOrEmpty(raw?.id);
  return {
    id: pollId,
    question: raw?.question || "",
    options: Array.isArray(raw?.options)
      ? raw.options.map((o: any) => {
          const optionId = toStringOrEmpty(o?.id ?? o?.option_id);
          return {
            id: optionId,
            text: o?.text || o?.option_text || o?.label || "",
            votes: normalizeVoteIds(o?.votes, optionId),
          };
        })
      : [],
  };
}

function extractArrayPayload<T>(payload: any): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (Array.isArray(payload?.data)) return payload.data as T[];
  if (Array.isArray(payload?.posts)) return payload.posts as T[];
  if (Array.isArray(payload?.news)) return payload.news as T[];
  return [];
}

function extractObjectPayload<T>(payload: any): T {
  return (payload?.data ?? payload?.post ?? payload?.comment ?? payload) as T;
}

function logNewsSuccess(action: string, response: any, parsed?: any) {
  console.log(`[News API] ${action} response`, {
    status: response?.status,
    url: response?.config?.url,
    raw: response?.data,
    parsed,
  });
}

function logNewsError(action: string, error: unknown) {
  const axiosError = error as AxiosError<any>;
  console.error(`[News API] ${action} failed`, {
    message: axiosError?.message,
    code: axiosError?.code,
    status: axiosError?.response?.status,
    url: axiosError?.config?.url,
    response: axiosError?.response?.data,
  });
}

// News Posts
export async function fetchNewsPosts(): Promise<NewsPost[]> {
  try {
    const response = await api.get("/news");
    const parsed = extractArrayPayload<any>(response.data).map(normalizeNewsPost);
    logNewsSuccess("fetchNewsPosts", response, parsed);
    return parsed;
  } catch (error) {
    logNewsError("fetchNewsPosts", error);
    throw error;
  }
}

export async function createNewsPost(payload: {
   title: string;  
  content: string;
  images?: File[];
  poll?: { question: string; options: string[] };
}): Promise<NewsPost> {
  try {
    const formData = new FormData();
    formData.append("title", payload.title);
    formData.append("content", payload.content);

    if (payload.images?.length) {
      // Backend currently accepts a single `image` field (not images[]).
      formData.append("image", payload.images[0]);
    }

    if (payload.poll) {
      formData.append("poll[question]", payload.poll.question);
      payload.poll.options.forEach((opt, i) => {
        formData.append(`poll[options][${i}]`, opt);
      });
    }

    const response = await api.post("/news", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    const parsed = normalizeNewsPost(extractObjectPayload<any>(response.data));
    logNewsSuccess("createNewsPost", response, parsed);
    return parsed;
  } catch (error) {
    logNewsError("createNewsPost", error);
    throw error;
  }
}

export async function deleteNewsPost(postId: string): Promise<void> {
  try {
    const response = await api.delete(`/news/${postId}`);
    logNewsSuccess("deleteNewsPost", response);
  } catch (error) {
    logNewsError("deleteNewsPost", error);
    throw error;
  }
}

// Comments
export async function addComment(
  postId: string,
  content: string
): Promise<NewsComment> {
  try {
    const response = await api.post(`/news/${postId}/comments`, {
      comment: content,
      content, // compatibility with backends expecting `content`
    });
    const raw = extractObjectPayload<any>(response.data);
    const parsed = normalizeNewsComment(
      raw && typeof raw === "object" && raw.comment && typeof raw.comment === "object"
        ? raw.comment
        : raw
    );
    logNewsSuccess("addComment", response, parsed);
    return parsed;
  } catch (error) {
    logNewsError("addComment", error);
    throw error;
  }
}

// Poll Votes
export async function voteOnNewsPoll(
  postId: string,
  optionId: string
): Promise<NormalizedNewsPoll | undefined> {
  try {
    const response = await api.post(`/news/${postId}/poll/vote`, {
      option_id: optionId,
    });
    const raw = extractObjectPayload<any>(response.data);
    const parsed = raw?.options ? normalizeNewsPoll(raw) : undefined;
    logNewsSuccess("voteOnNewsPoll", response, parsed);
    return parsed;
  } catch (error) {
    logNewsError("voteOnNewsPoll", error);
    throw error;
  }
}
