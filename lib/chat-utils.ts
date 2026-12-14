import type {
  ChatMessage,
  ConversationMember,
  ConversationSummary,
} from "@/lib/types";

export function otherMembers(
  conversation: ConversationSummary,
  meId: string,
): ConversationMember[] {
  return conversation.members.filter((member) => member.user_id !== meId);
}

export function memberName(member: ConversationMember | undefined | null) {
  return member?.nickname || member?.profile?.display_name || "Member";
}

export function conversationTitle(
  conversation: ConversationSummary | null,
  meId: string,
): string {
  if (!conversation) return "";
  if (conversation.is_group) {
    return conversation.group_name?.trim() || "Group chat";
  }
  const other = otherMembers(conversation, meId)[0];
  return memberName(other);
}

export function conversationAvatar(
  conversation: ConversationSummary | null,
  meId: string,
): string | null {
  if (!conversation) return null;
  if (conversation.is_group) return conversation.group_avatar;
  return otherMembers(conversation, meId)[0]?.profile?.avatar_url ?? null;
}

export function conversationUsernames(
  conversation: ConversationSummary | null,
  meId: string,
): string {
  if (!conversation) return "";
  if (conversation.is_group) {
    return `${conversation.members.length} member${conversation.members.length === 1 ? "" : "s"}`;
  }
  const other = otherMembers(conversation, meId)[0];
  return other?.profile?.username ? `@${other.profile.username}` : "";
}

export function messagePreview(message: ChatMessage | null): string {
  if (!message) return "Say hi 👋";
  if (message.is_unsent) return "Message unsent";
  if (message.is_expired) return "Opened a disappearing photo";
  if (!message.payload) return "Encrypted message";
  switch (message.type) {
    case "gif":
      return "Sent a GIF";
    case "sticker":
      return "Sent a sticker";
    case "image":
      return "Sent a photo";
    case "system":
      return message.payload.systemText ?? "Chat updated";
    default:
      return message.payload.text?.trim() || "Message";
  }
}

export function senderDisplayName(
  conversation: ConversationSummary,
  senderId: string | null,
): string {
  if (!senderId) return "Someone";
  const member = conversation.members.find((m) => m.user_id === senderId);
  return memberName(member);
}

export function isSameGroup(
  current: ChatMessage,
  neighbour: ChatMessage | undefined,
) {
  if (!neighbour) return false;
  if (current.type === "system" || neighbour.type === "system") return false;
  if (neighbour.sender_id !== current.sender_id) return false;
  const gap = Math.abs(
    new Date(current.created_at).getTime() -
      new Date(neighbour.created_at).getTime(),
  );
  return gap <= 2 * 60 * 1000;
}

export function isMine(message: ChatMessage, meId: string) {
  return message.sender_id === meId;
}

export function dayKey(iso: string) {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
