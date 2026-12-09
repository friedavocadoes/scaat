"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";

import { useChat } from "@/components/chat/chat-provider";
import { UserAvatar } from "@/components/user-avatar";
import { haptics } from "@/lib/haptics";

export function NotificationBanner() {
  const { notification, dismissNotification, openConversation } = useChat();
  const draggedRef = React.useRef(false);

  React.useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => dismissNotification(), 4000);
    return () => clearTimeout(timer);
  }, [notification, dismissNotification]);

  return (
    <AnimatePresence mode="wait">
      {notification ? (
        <motion.div
          key={notification.id}
          initial={{ y: -80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -80, opacity: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
          drag="y"
          dragConstraints={{ top: -90, bottom: 0 }}
          dragElastic={0.12}
          onDragStart={() => {
            draggedRef.current = true;
          }}
          onDragEnd={(_, info) => {
            if (info.offset.y < -28 || info.velocity.y < -350) {
              haptics.medium();
              dismissNotification();
            }
            setTimeout(() => {
              draggedRef.current = false;
            }, 60);
          }}
          onClick={() => {
            if (draggedRef.current) return;
            haptics.light();
            openConversation(notification.conversationId);
            dismissNotification();
          }}
          className="fixed left-3 right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto flex max-w-sm cursor-pointer touch-none select-none items-center gap-2.5 rounded-2xl border border-white/[0.12] bg-[#16161A]/90 p-2.5 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.9)] backdrop-blur-xl"
        >
          <UserAvatar
            name={notification.senderName}
            src={notification.senderAvatar}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5">
              <p className="truncate text-xs font-semibold">
                {notification.senderName}
              </p>
              {notification.groupName ? (
                <p className="truncate text-[10px] text-white/35">
                  {notification.groupName}
                </p>
              ) : null}
            </div>
            <p className="truncate text-[11px] text-muted-foreground">
              {notification.preview}
            </p>
          </div>
          <span className="shrink-0 text-[9px] text-white/25">now</span>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
