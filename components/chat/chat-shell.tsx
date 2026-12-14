"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Lock, Send } from "lucide-react";

import { ChatProvider, useChat } from "@/components/chat/chat-provider";
import { ChatView } from "@/components/chat/chat-view";
import { ConversationSearch } from "@/components/chat/conversation-search";
import { DetailsDrawer } from "@/components/chat/details-drawer";
import { NewChatDialog } from "@/components/chat/new-chat-dialog";
import { NotificationBanner } from "@/components/chat/notification-banner";
import { ProfileDialog } from "@/components/chat/profile-dialog";
import { Sidebar } from "@/components/chat/sidebar";
import { PushPresenceTracker } from "@/components/PushPresenceTracker";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { useMediaQuery } from "@/lib/use-media-query";
import { useVisualViewport } from "@/hooks/useVisualViewport";
import { useTabNotifications } from "@/hooks/useTabNotifications";

function EmptyState({ onNewChat }: { onNewChat: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
      <div className="flex size-24 items-center justify-center rounded-full border border-white/[0.07] bg-white/[0.02]">
        <Send className="size-9 text-white/60" />
      </div>
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Your messages</h2>
        <p className="mt-1.5 max-w-[280px] text-sm leading-relaxed text-muted-foreground">
          Send a private photo or message to a friend or group.
        </p>
      </div>
      <Button onClick={onNewChat} size="sm">
        Send message
      </Button>
      <p className="mt-6 flex items-center gap-1.5 text-[10px] text-white/20">
        <Lock className="size-3" />
        Encrypted on your device before sending
      </p>
    </div>
  );
}

function ChatShellInner({
  onSignOut,
  onProfileUpdated,
  secretiveMode,
  initialConversationId,
}: {
  onSignOut: () => void;
  onProfileUpdated: (profile: Profile) => void;
  secretiveMode: boolean;
  initialConversationId?: string | null;
}) {
  const { activeId, openConversation, conversations } = useChat();
  const [detailsFor, setDetailsFor] = React.useState<string | null>(null);
  const [newChatOpen, setNewChatOpen] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const isMobile = useMediaQuery("(max-width: 767px)");
  const { height, offsetTop, isKeyboardOpen } = useVisualViewport();
  const detailsOpen = Boolean(activeId) && detailsFor === activeId;

  const totalUnread = conversations.reduce(
    (sum, conversation) =>
      sum + (conversation.isMuted ? 0 : conversation.unreadCount ?? 0),
    0,
  );
  useTabNotifications(totalUnread);

  const openedInitialRef = React.useRef(false);
  React.useEffect(() => {
    if (openedInitialRef.current || !initialConversationId) return;
    if (!conversations.some((c) => c.id === initialConversationId)) return;
    openedInitialRef.current = true;
    const timer = setTimeout(
      () => openConversation(initialConversationId),
      0,
    );
    return () => clearTimeout(timer);
  }, [initialConversationId, conversations, openConversation]);

  // Keep the page itself from panning when the iOS keyboard opens; the shell
  // follows the visual viewport instead.
  React.useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  React.useEffect(() => {
    if (!activeId) return;
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    window.history.pushState({ scaatChat: activeId }, "");
    const handlePop = () => openConversation(null);
    window.addEventListener("popstate", handlePop, { once: true });
    return () => window.removeEventListener("popstate", handlePop);
  }, [activeId, openConversation]);

  const handleBack = () => {
    haptics.light();
    if (
      window.matchMedia("(max-width: 767px)").matches &&
      window.history.state?.scaatChat
    ) {
      window.history.back();
    } else {
      openConversation(null);
    }
  };

  return (
    <div
      style={
        height > 0 ? { height: `${height}px`, top: `${offsetTop}px` } : undefined
      }
      className="fixed inset-x-0 z-0 flex h-dvh w-full touch-manipulation flex-col overflow-hidden overscroll-none bg-black text-foreground [-webkit-tap-highlight-color:transparent] md:flex-row"
    >
      <aside
        className={cn(
          "h-full w-full shrink-0 md:block md:w-[360px] md:border-r md:border-border",
          activeId ? "hidden" : "block",
        )}
      >
        <Sidebar
          onNewChat={() => setNewChatOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
          onSignOut={onSignOut}
        />
      </aside>

      <main
        className={cn(
          "relative h-full min-w-0 flex-1 overflow-hidden",
          activeId ? "flex" : "hidden md:flex",
        )}
      >
        {activeId ? (
          <motion.div
            initial={isMobile ? { x: "100%" } : false}
            animate={{ x: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 40 }}
            className="flex h-full w-full min-w-0"
          >
            <ChatView
              key={activeId}
              secretive={secretiveMode}
              isKeyboardOpen={isKeyboardOpen}
              onOpenSearch={() => {
                haptics.light();
                setDetailsFor(null);
                setSearchOpen(true);
              }}
              onOpenDetails={() => {
                haptics.light();
                setDetailsFor((current) =>
                  current === activeId ? null : activeId,
                );
              }}
              onBack={handleBack}
            />
          </motion.div>
        ) : (
          <EmptyState onNewChat={() => setNewChatOpen(true)} />
        )}
        <DetailsDrawer
          key={activeId ?? "none"}
          open={detailsOpen}
          onClose={() => setDetailsFor(null)}
          onOpenSearch={() => {
            setDetailsFor(null);
            setSearchOpen(true);
          }}
        />
      </main>

      <NewChatDialog
        key={newChatOpen ? "open" : "closed"}
        open={newChatOpen}
        onOpenChange={setNewChatOpen}
      />
      <ProfileDialog
        key={profileOpen ? "open" : "closed"}
        open={profileOpen}
        onOpenChange={setProfileOpen}
        onUpdated={onProfileUpdated}
      />
      <NotificationBanner />
      <PushPresenceTracker />
      {searchOpen ? (
        <ConversationSearch onClose={() => setSearchOpen(false)} />
      ) : null}
    </div>
  );
}

export function ChatShell({
  me,
  privateKey,
  onSignOut,
  onProfileUpdated,
  secretiveMode = false,
  initialConversationId = null,
}: {
  me: Profile;
  privateKey: CryptoKey;
  onSignOut: () => void;
  onProfileUpdated: (profile: Profile) => void;
  secretiveMode?: boolean;
  initialConversationId?: string | null;
}) {
  return (
    <ChatProvider me={me} privateKey={privateKey}>
      <ChatShellInner
        onSignOut={onSignOut}
        onProfileUpdated={onProfileUpdated}
        secretiveMode={secretiveMode}
        initialConversationId={initialConversationId}
      />
    </ChatProvider>
  );
}
