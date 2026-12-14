export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type MessageType = "text" | "gif" | "sticker" | "image" | "system";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export type PublicProfile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  public_key: JsonWebKey | null;
  is_hidden: boolean;
  updated_at: string;
};

export type Profile = PublicProfile & {
  notifications_enabled: boolean;
  approval_status: ApprovalStatus;
  approved_at: string | null;
};

export type GodUser = {
  id: string;
  email: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_hidden: boolean;
  updated_at: string;
  last_sign_in_at: string | null;
  approval_status: ApprovalStatus;
  approved_at: string | null;
  signed_up_at: string | null;
};

export type LoginAccount = {
  username: string;
  userId: string;
  email: string;
  passcodeSet: boolean;
  createdAt: string;
  profile: {
    id: string;
    display_name: string;
    avatar_url: string | null;
    is_hidden: boolean;
  } | null;
};

export type KeyMaterial = {
  encrypted_private_key: string | null;
  key_salt: string | null;
};

export type ConversationRow = {
  id: string;
  is_group: boolean;
  group_name: string | null;
  group_avatar: string | null;
  wallpaper_url: string | null;
  created_by: string | null;
  updated_at: string;
};

export type ConversationMemberRow = {
  conversation_id: string;
  user_id: string;
  nickname: string | null;
  role: "member" | "admin";
  wrapped_room_key: string;
  last_read_at: string;
  is_muted: boolean;
};

export type ConversationMember = ConversationMemberRow & {
  profile: PublicProfile | null;
};

export type ReactionMap = Record<string, string[]>;

export type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  type: MessageType;
  ciphertext: string;
  iv: string;
  reply_to_id: string | null;
  reactions: ReactionMap;
  is_unsent: boolean;
  unsent_at: string | null;
  unsent_by: string | null;
  is_view_once: boolean;
  storage_path: string | null;
  viewed_by: Array<{ user_id: string; viewed_at: string }>;
  is_expired: boolean;
  created_at: string;
};

export type MessagePayload = {
  text?: string;
  mediaUrl?: string;
  mediaAspectRatio?: number;
  /** Human readable text for 'system' messages. */
  systemText?: string;
};

export type ChatMessage = MessageRow & {
  payload: MessagePayload | null;
  decryptError?: boolean;
  pending?: boolean;
  failed?: boolean;
};

export type ConversationSummary = ConversationRow & {
  members: ConversationMember[];
  lastMessage: ChatMessage | null;
  roomKey: CryptoKey | null;
  unread: boolean;
  unreadCount: number;
  isMuted: boolean;
};

export type SendInput = {
  type: MessageType;
  payload: MessagePayload;
  replyToId?: string | null;
  isViewOnce?: boolean;
  storagePath?: string | null;
};

export type MediaItem = {
  id: string;
  url: string;
  previewUrl: string;
  width: number;
  height: number;
  title: string;
  kind: "gif" | "sticker";
};

export type InAppNotification = {
  id: string;
  conversationId: string;
  senderName: string;
  senderAvatar: string | null;
  groupName: string | null;
  preview: string;
  createdAt: string;
};
