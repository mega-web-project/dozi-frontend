import api from "@/lib/axios";
import type { Message } from "@/types/chat";

/**
 * Laravel API client — matches routes in api.php (v1 prefix is in baseURL).
 */

// ─── Auth (Public) ───

export async function generateQr() {
  const { data } = await api.post("/qr/generate");
  return data as { token: string; qr_code: string };
}

export async function verifyQrOtp(otp: string, token: string) {
  const { data } = await api.post("/qr/verify", { otp, token });
  return data as { token: string; user: { id: string; name: string; email: string; phone?: string; avatar?: string } };
}

export async function requestActivation(email: string) {
  const { data } = await api.post("/request-activation", { email });
  return data;
}

export async function verifyOtp(otp: string, email: string) {
  const { data } = await api.post("/verify-otp", { otp, email });
  return data as { token: string; user: { id: string; name: string; email: string; phone?: string; avatar?: string } };
}

export async function setPassword(token: string, password: string, password_confirmation: string) {
  const { data } = await api.post("/set-password", { token, password, password_confirmation });
  return data;
}

export async function resendOtp(email: string) {
  const { data } = await api.post("/resend-otp", { email });
  return data;
}

export async function loginApi(email: string, password: string) {
  const { data } = await api.post("/login", { email, password });
  return data as { token: string; user: { id: string; name: string; email: string; phone?: string; avatar?: string } };
}

// ─── Auth (Protected) ───

export async function scanQr(token: string) {
  const { data } = await api.post("/scan", { token });
  return data;
}

export async function fetchCurrentUser() {
  const { data } = await api.get("/me");
  return data;
}

export async function logoutApi() {
  await api.post("/logout");
}

// ─── User Profile ───

export async function uploadAvatar(file: File) {
  const formData = new FormData();
  formData.append("avatar", file);
  const { data } = await api.post("/user/avatar", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data as { avatar_url: string };
}

export async function updateProfile(payload: { name?: string; email?: string }) {
  const { data } = await api.put("/user/profile", payload);
  return data;
}

// ─── Contacts & Users ───

export async function fetchContacts() {
  const { data } = await api.get("/contacts");
  return data;
}

export async function fetchAllUsers() {
  const { data } = await api.get("/users");
  return data;
}

// ─── Conversations ───

export async function fetchConversations() {
  const { data } = await api.get("/conversations");
  return data;
}

export async function fetchConversation(conversationId: string) {
  const { data } = await api.get(`/conversations/${conversationId}`);
  return unwrapConversationPayload(data);
}

function unwrapConversationPayload(data: any) {
  return data?.conversation ?? data?.data?.conversation ?? data?.data ?? data;
}

export async function createConversation(payload: {
  conversation_id?: string | number;
  name?: string;
  title?: string;
  group_name?: string;
  group_logo?: File;
  group_banner?: File;
  group_description?: string;
  group_settings?: {
    who_can_send_messages?: "all" | "admins";
    who_can_edit_info?: "all" | "admins";
    allow_member_invite?: boolean;
  };
  type?: string;
  is_group?: boolean;
  participant_ids?: (string | number)[];
}) {
  const formData = new FormData();
  if (payload.conversation_id != null) {
    formData.append("conversation_id", String(payload.conversation_id));
  }
  if (payload.type) formData.append("type", payload.type);
  if (payload.name) formData.append("name", payload.name);
  if (payload.title) formData.append("title", payload.title);
  if (payload.group_name) formData.append("group_name", payload.group_name);
  if (payload.group_logo) formData.append("group_logo", payload.group_logo);
  if (payload.group_banner) formData.append("group_banner", payload.group_banner);
  if (payload.group_description) formData.append("group_description", payload.group_description);
  payload.participant_ids?.forEach((id) => formData.append("participant_ids[]", String(id)));
  if (payload.group_settings?.who_can_send_messages) {
    formData.append("group_settings[who_can_send_messages]", payload.group_settings.who_can_send_messages);
  }
  if (payload.group_settings?.who_can_edit_info) {
    formData.append("group_settings[who_can_edit_info]", payload.group_settings.who_can_edit_info);
  }
  if (typeof payload.group_settings?.allow_member_invite === "boolean") {
    formData.append(
      "group_settings[allow_member_invite]",
      payload.group_settings.allow_member_invite ? "1" : "0"
    );
  }

  const { data } = await api.post("/conversations", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return unwrapConversationPayload(data);
}

export async function createPrivateChat(userId: string) {
  const { data } = await api.post("/conversations/private", { user_id: userId });
  return unwrapConversationPayload(data);
}

export async function addParticipant(conversationId: string, userId: string) {
  return createConversation({
    conversation_id: conversationId,
    participant_ids: [userId],
  });
}

export async function removeParticipant(conversationId: string, userId: string) {
  const { data } = await api.delete(`/conversations/${conversationId}/participants/${userId}`);
  return data;
}

export async function updateParticipantRole(conversationId: string, userId: string, role: "admin" | "member") {
  const { data } = await api.put(`/conversations/${conversationId}/participants/${userId}/role`, { role });
  return data;
}

// ─── Messages ───

export async function fetchMessages(conversationId: string): Promise<Message[]> {
  const { data } = await api.get(`/conversations/${conversationId}/messages`);
  return data;
}

export async function sendMessage(conversationId: string, payload: {
  body?: string;
  type: string;
  reply_to?: string;
  media?: File[];
  uploaded_media?: Array<{
    key: string;
    file_type: string;
    file_size?: number;
  }>;
  file_name?: string;
  original_file_name?: string;
  onUploadProgress?: (progressPercent: number) => void;
}): Promise<Message> {
  const formData = new FormData();
  formData.append("type", payload.type);
  if (payload.body) formData.append("body", payload.body);
  if (payload.reply_to) formData.append("reply_to", payload.reply_to);
  if (payload.file_name) formData.append("file_name", payload.file_name);
  if (payload.original_file_name) formData.append("original_file_name", payload.original_file_name);
  if (payload.uploaded_media?.length) {
    payload.uploaded_media.forEach((media, index) => {
      formData.append(`uploaded_media[${index}][key]`, media.key);
      formData.append(`uploaded_media[${index}][file_type]`, media.file_type);
      if (typeof media.file_size === "number") {
        formData.append(`uploaded_media[${index}][file_size]`, String(media.file_size));
      }
    });
  }
  if (payload.media) {
    payload.media.forEach((file) => formData.append("media[]", file));
  }
  const { data } = await api.post(`/conversations/${conversationId}/messages`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
    onUploadProgress: (event) => {
      if (!payload.onUploadProgress || !event.total) return;
      const pct = Math.max(0, Math.min(100, Math.round((event.loaded * 100) / event.total)));
      payload.onUploadProgress(pct);
    },
  });
  return data;
}

export async function markAsRead(messageId: string): Promise<void> {
  await api.post(`/messages/${messageId}/read`);
}

export async function updateMessage(messageId: string, body: string): Promise<any> {
  const { data } = await api.patch(`/messages/${messageId}`, { body });
  return data;
}

export async function voteChatPoll(
  conversationId: string,
  messageId: string,
  optionId: string
): Promise<any> {
  try {
    const { data } = await api.post(
      `/conversations/${conversationId}/messages/${messageId}/poll/vote`,
      { option_id: optionId }
    );
    return data;
  } catch (err: any) {
    const status = err?.response?.status;
    if (status !== 404 && status !== 405) throw err;
    const { data } = await api.post(`/messages/${messageId}/poll/vote`, { option_id: optionId });
    return data;
  }
}

// ─── Typing Indicators ───

export async function sendTypingEvent(conversationId: string, isTyping: boolean = true): Promise<void> {
  await api.post(`/conversations/${conversationId}/typing`, { is_typing: isTyping });
}

// ─── Calls ───

export async function startCall(payload: { conversation_id: string; type: "audio" | "video"; participant_ids: Array<string | number> }) {
  const participantIds = payload.participant_ids
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id));
  const { data } = await api.post("/call/start", {
    participant_ids: participantIds,
    type: payload.type === "audio" ? "voice" : "video",
    conversation_id: payload.conversation_id,
  });
  return data;
}

export async function generateMessageUploadUrl(
  conversationId: string,
  payload: { file_name: string; file_type: string; file_size: number }
) {
  const { data } = await api.post(`/conversations/${conversationId}/messages/upload-url`, payload);
  return data as {
    upload_url: string;
    upload_headers?: Record<string, string>;
    key: string;
    file_url: string;
    expires_at: string;
    max_size_bytes: number;
  };
}

export async function acceptCall(payload: { call_id: string; caller_id: string | number }) {
  const callerId = Number(payload.caller_id);
  const { data } = await api.post("/call/accept", {
    call_id: payload.call_id,
    caller_id: Number.isFinite(callerId) ? callerId : payload.caller_id,
  });
  return data;
}

export async function endCall(payload: { call_id: string; participant_ids: Array<string | number> }) {
  const participantIds = payload.participant_ids
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id));
  const { data } = await api.post("/call/end", {
    call_id: payload.call_id,
    participant_ids: participantIds,
  });
  return data;
}

export async function sendCallSignal(payload: {
  conversation_id: string;
  to_user_id: string;
  signal: { type: "offer" | "answer" | "ice-candidate"; payload: any };
  type?: "video" | "audio";
}) {
  const { data } = await api.post("/call/signal", payload);
  return data;
}

export async function fetchCallHistory() {
  const { data } = await api.get("/call/history");
  return data;
}

// ——— Suggestion Portal ———

export interface SuggestionItem {
  id: string;
  title: string;
  body: string;
  status?: string;
  created_at?: string;
  anonymous?: boolean;
}

function normalizeSuggestion(raw: any): SuggestionItem {
  return {
    id: raw?.id?.toString?.() ?? `suggestion-${Date.now()}`,
    title: raw?.title ?? raw?.subject ?? "Suggestion",
    body: raw?.body ?? raw?.message ?? raw?.content ?? "",
    status: raw?.status ?? "new",
    created_at: raw?.created_at ?? raw?.createdAt ?? new Date().toISOString(),
    anonymous: Boolean(raw?.anonymous ?? raw?.is_anonymous ?? true),
  };
}

export async function fetchSuggestions(): Promise<SuggestionItem[]> {
  try {
    const { data } = await api.get("/suggestions");
    const arr = Array.isArray(data) ? data : data?.suggestions ?? data?.data ?? [];
    return (Array.isArray(arr) ? arr : []).map(normalizeSuggestion);
  } catch (err: any) {
    const status = err?.response?.status;
    if (status !== 404 && status !== 405) {
      throw err;
    }
    const { data } = await api.get("/admin/suggestions");
    const arr = Array.isArray(data) ? data : data?.suggestions ?? data?.data ?? [];
    return (Array.isArray(arr) ? arr : []).map(normalizeSuggestion);
  }
}

export async function createSuggestion(payload: { title: string; body: string }): Promise<SuggestionItem> {
  const { data } = await api.post("/suggestions", {
    title: payload.title,
    body: payload.body,
    is_anonymous: true,
    target_role: "hr",
  });
  const suggestion = data?.suggestion ?? data?.data ?? data;
  return normalizeSuggestion(suggestion);
}

export async function fetchMySuggestions(): Promise<SuggestionItem[]> {
  const { data } = await api.get("/suggestions/mine");
  const arr = Array.isArray(data) ? data : data?.suggestions ?? data?.data ?? [];
  return (Array.isArray(arr) ? arr : []).map(normalizeSuggestion);
}

export async function updateSuggestionStatus(
  suggestionId: string,
  status: "new" | "reviewed" | "resolved"
): Promise<SuggestionItem> {
  try {
    const { data } = await api.patch(`/suggestions/${suggestionId}/status`, { status });
    const suggestion = data?.suggestion ?? data?.data ?? data;
    return normalizeSuggestion(suggestion);
  } catch (err: any) {
    const httpStatus = err?.response?.status;
    if (httpStatus !== 404 && httpStatus !== 405) {
      throw err;
    }
    const { data } = await api.patch(`/admin/suggestions/${suggestionId}/status`, { status });
    const suggestion = data?.suggestion ?? data?.data ?? data;
    return normalizeSuggestion(suggestion);
  }
}
