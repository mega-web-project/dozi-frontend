export interface User {
  id: string;
  name: string;
  avatar: string;
  status: string;
  online: boolean;
  lastSeen?: string;
}

export interface PollOption {
  id: string;
  text: string;
  imageUrl?: string;
  votes: string[];
}

export interface Poll {
  question: string;
  options: PollOption[];
  allowMultiple?: boolean;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  text: string;
  createdAt?: string;
  updatedAt?: string;
  timestamp: string;
  status: "uploading" | "failed" | "sent" | "delivered" | "read";
  type: "text" | "image" | "video" | "document" | "audio" | "poll";
  is_me?: boolean;
  imageUrl?: string;
  videoUrl?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: string;
  uploadProgress?: number;
  audioDuration?: number;
  audioUrl?: string;
  poll?: Poll;
  replyTo?: {
    id: string;
    senderId: string;
    text: string;
    type: string;
  };
  edited?: boolean;
}

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";

export interface TaskAttachment {
  id: string;
  type: "file" | "link";
  name: string;
  url: string;
  size?: string;
}

export interface ProjectTask {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string;
  createdBy: string;
  createdAt: string;
  completedAt?: string;
  dueDate?: string;
  attachments?: TaskAttachment[];
  reminderSent?: boolean;
}

export interface Project {
  id: string;
  chatId: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: string;
  tasks: ProjectTask[];
}

export interface CallRecord {
  id: string;
  contactId: string;
  type: "audio" | "video";
  direction: "incoming" | "outgoing" | "missed";
  duration: number;
  timestamp: string;
  date: string;
}

export type GroupRole = "admin" | "member";

export interface ChatParticipant {
  id: string;
  name: string;
  avatar?: string;
  online?: boolean;
  lastSeen?: string;
  status?: string;
  role?: GroupRole;
}

export interface Chat {
  id: string;
  type: "private" | "group";
  name?: string;
  title?: string;
  groupName?: string;
  groupDescription?: string;
  groupBanner?: string;
  groupLogo?: string;
  participants: string[];
  participantDetails?: ChatParticipant[];
  lastMessage?: Message;
  unreadCount: number;
  avatar?: string;
  isTyping?: boolean;
}
