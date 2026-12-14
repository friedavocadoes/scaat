"use client";

import * as React from "react";
import { TerminalSquare } from "lucide-react";

import { signOutAction } from "@/app/actions/auth";
import { ApprovalGate } from "@/components/ApprovalGate";
import { AuthScreen } from "@/components/auth/auth-screen";
import { LoginPasscodeScreen } from "@/components/auth/login-passcode-screen";
import { PinUnlockScreen } from "@/components/auth/pin-unlock-screen";
import { ChatShell } from "@/components/chat/chat-shell";
import { SplashLoader } from "@/components/loader";
import { KeySetupScreen } from "@/components/onboarding/key-setup-screen";
import { OnboardingScreen } from "@/components/onboarding/onboarding-screen";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fetchProfile, getMyLoginState } from "@/lib/chat-api";
import { clearIdentityKey, getCachedIdentityKey } from "@/lib/idb";
import { syncPushAppMode } from "@/lib/push";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  clearOauthPending,
  enterSecretiveMode,
  isSecretiveMode,
} from "@/lib/secretive";
import type { Profile } from "@/lib/types";

type AppState =
  | { stage: "loading" }
  | { stage: "signed_out"; error?: string | null }
  | { stage: "onboarding"; userId: string; email: string; reservedUsername?: string | null }
  | { stage: "approval"; profile: Profile }
  | { stage: "key_setup"; profile: Profile }
  | { stage: "passcode_setup"; username: string }
  | { stage: "locked"; profile: Profile }
  | { stage: "ready"; profile: Profile; privateKey: CryptoKey };

function ConfigNeededScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center px-5">
      <div className="w-full max-w-md rounded-2xl border border-border bg-[#0D0D10] p-6">
        <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#3797F0] to-[#7C3AED]">
          <TerminalSquare className="size-5 text-white" />
        </div>
        <h1 className="text-xl font-semibold">Connect Supabase to continue</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Copy <code className="text-foreground">.env.example</code> to{" "}
          <code className="text-foreground">.env.local</code> and fill in your
          project keys, then restart the dev server.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-xl border border-border bg-black p-3 text-xs leading-relaxed text-muted-foreground">
          {`NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
KLIPY_API_KEY=...`}
        </pre>
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Run the Scaat migrations in{" "}
          <code className="text-foreground">supabase/migrations/</code> in the
          Supabase SQL editor, then sign in to request access.
        </p>
      </div>
    </div>
  );
}

export function AppRoot() {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const [state, setState] = React.useState<AppState>({ stage: "loading" });
  const [secretiveMode, setSecretiveMode] = React.useState(false);

  const [pendingChatId, setPendingChatId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const wipe = () => setState({ stage: "loading" });
    window.addEventListener("scaat:wipe", wipe);
    return () => window.removeEventListener("scaat:wipe", wipe);
  }, []);

  React.useEffect(() => {
    if (!configured) return;
    let cancelled = false;

    const params = new URLSearchParams(window.location.search);
    const authError = params.get("auth_error");
    const deepLinkChatId = params.get("chat");
    const secretiveFromUrl = params.get("secretive") === "1";
    if (secretiveFromUrl) {
      enterSecretiveMode();
      clearOauthPending();
    }
    const secretive = secretiveFromUrl || isSecretiveMode();
    if (window.location.search) {
      window.history.replaceState({}, "", window.location.pathname);
    }

    const supabase = getSupabaseBrowserClient();

    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (cancelled) return;
        setSecretiveMode(secretive);
        if (deepLinkChatId) setPendingChatId(deepLinkChatId);

        if (user) {
          void syncPushAppMode(secretive ? "secretive" : "normal");
        }

        if (!user) {
          if (authError) {
            const cancelledError =
              authError === "missing_code" || authError.includes("access_denied");
            setState({
              stage: "signed_out",
              error: cancelledError
                ? "Sign-in was cancelled."
                : "Sign-in didn’t finish. Try again.",
            });
          } else {
            setState({ stage: "signed_out" });
          }
          return;
        }

        const loginState = await getMyLoginState(supabase);
        if (cancelled) return;
        if (loginState && !loginState.hasPasscode) {
          setState({
            stage: "passcode_setup",
            username: loginState.username,
          });
          return;
        }

        const profile = await fetchProfile(supabase, user.id);
        if (cancelled) return;
        if (!profile) {
          setState({
            stage: "onboarding",
            userId: user.id,
            email: user.email ?? "",
            reservedUsername: loginState?.username ?? null,
          });
          return;
        }
        if (profile.approval_status !== "approved") {
          setState({ stage: "approval", profile });
          return;
        }
        if (!profile.public_key) {
          setState({ stage: "key_setup", profile });
          return;
        }

        const cached = secretive
          ? undefined
          : await getCachedIdentityKey(user.id).catch(() => undefined);
        if (cancelled) return;
        if (cached) {
          setState({ stage: "ready", profile, privateKey: cached });
        } else {
          setState({ stage: "locked", profile });
        }
      } catch (cause) {
        if (cancelled) return;
        setState({
          stage: "signed_out",
          error:
            cause instanceof Error
              ? cause.message
              : "Something went wrong while opening the app.",
        });
      }
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && !cancelled) {
        setState({ stage: "signed_out" });
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [configured]);

  const handleSignOut = React.useCallback(async () => {
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await clearIdentityKey(user.id).catch(() => undefined);
      }
      try {
        await signOutAction();
      } catch {
        // Cookie cleanup is best-effort; the local sign-out below always runs.
      }
      await supabase.auth.signOut();
    } catch {
      // Ignore network failures on sign-out.
    }
    setPendingChatId(null);
    setState({ stage: "signed_out" });
  }, []);

  const handleApproved = React.useCallback(async (profile: Profile) => {
    const supabase = getSupabaseBrowserClient();
    const fresh = await fetchProfile(supabase, profile.id);
    if (!fresh) return;
    if (!fresh.public_key) {
      setState({ stage: "key_setup", profile: fresh });
      return;
    }
    const cached = isSecretiveMode()
      ? undefined
      : await getCachedIdentityKey(fresh.id).catch(() => undefined);
    if (cached) {
      setState({ stage: "ready", profile: fresh, privateKey: cached });
    } else {
      setState({ stage: "locked", profile: fresh });
    }
  }, []);

  let content: React.ReactNode;
  if (!configured) {
    content = <ConfigNeededScreen />;
  } else {
    switch (state.stage) {
      case "loading":
        content = <SplashLoader />;
        break;
      case "signed_out":
        content = <AuthScreen error={state.error} />;
        break;
      case "onboarding":
        content = (
          <OnboardingScreen
            userId={state.userId}
            email={state.email}
            reservedUsername={state.reservedUsername}
            onSignOut={() => void handleSignOut()}
            onComplete={(profile) => {
              if (profile.approval_status !== "approved") {
                setState({ stage: "approval", profile });
              } else {
                void handleApproved(profile);
              }
            }}
          />
        );
        break;
      case "approval":
        content = (
          <ApprovalGate
            profile={state.profile}
            onApproved={() => void handleApproved(state.profile)}
            onSignOut={() => void handleSignOut()}
          />
        );
        break;
      case "key_setup":
        content = (
          <KeySetupScreen
            profile={state.profile}
            onSignOut={() => void handleSignOut()}
            onComplete={(profile, privateKey) =>
              setState({ stage: "ready", profile, privateKey })
            }
          />
        );
        break;
      case "locked":
        content = (
          <PinUnlockScreen
            profile={state.profile}
            onSignOut={() => void handleSignOut()}
            onUnlocked={(privateKey) =>
              setState({ stage: "ready", profile: state.profile, privateKey })
            }
          />
        );
        break;
      case "passcode_setup":
        content = (
          <LoginPasscodeScreen
            username={state.username}
            onDone={() => window.location.reload()}
            onSignOut={() => void handleSignOut()}
          />
        );
        break;
      case "ready":
        content = (
          <ChatShell
            me={state.profile}
            privateKey={state.privateKey}
            secretiveMode={secretiveMode}
            initialConversationId={pendingChatId}
            onSignOut={() => void handleSignOut()}
            onProfileUpdated={(profile) =>
              setState({
                stage: "ready",
                profile,
                privateKey: state.privateKey,
              })
            }
          />
        );
        break;
    }
  }

  return (
    <TooltipProvider delayDuration={250}>
      {content}
    </TooltipProvider>
  );
}
