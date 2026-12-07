"use client";

import { UserAvatar, type AvatarSize } from "@/components/user-avatar";
import {
  conversationAvatar,
  conversationTitle,
} from "@/lib/chat-utils";
import type { ConversationSummary } from "@/lib/types";

export function ConversationAvatar({
  conversation,
  meId,
  size = "md",
  online = false,
}: {
  conversation: ConversationSummary;
  meId: string;
  size?: AvatarSize;
  online?: boolean;
}) {
  const title = conversationTitle(conversation, meId);
  const avatar = conversationAvatar(conversation, meId);
  return (
    <UserAvatar
      name={title}
      username={conversation.is_group ? conversation.group_name : undefined}
      src={avatar}
      size={size}
      online={online}
    />
  );
}
