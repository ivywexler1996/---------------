export type SupportThreadStatus = 'open' | 'closed';

export interface SupportThread {
  id: string;
  userId: string | null;
  status: SupportThreadStatus;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
  agentAlias: string;
  contactName: string | null;
  contactEmail: string | null;
  contactTelegram: string | null;
  unreadForAdmin: number;
  unreadForUser: number;
  joinedByAdminId: string | null;
  joinedAt: string | null;
  closedByAdminId: string | null;
  closedAt: string | null;
  ratingScore: number | null;
  ratingComment: string | null;
  ratedAt: string | null;
  folderId?: string | null;
  adminMuted?: boolean;
  adminNote?: string | null;
  adminNoteAuthorId?: string | null;
  adminNoteUpdatedAt?: string | null;
}

export interface SupportMessage {
  id: string;
  threadId: string;
  sender: 'user' | 'admin' | 'system';
  authorId: string | null;
  text: string;
  createdAt: string;
  readAt: string | null;
  kind: 'welcome' | 'queued' | 'agent_joined' | 'closed' | 'rating_request' | null;
  editedAt?: string | null;
}
