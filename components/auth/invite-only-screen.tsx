"use client";

import { ArrowLeft, LockKeyhole } from "lucide-react";

import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";

export function InviteOnlyScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/3 h-[420px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-[110px]"
        style={{
          background:
            "radial-gradient(closest-side, rgba(124,58,237,0.4), rgba(232,64,140,0.18), transparent)",
        }}
      />
      <div className="relative z-10 w-full max-w-sm text-center">
        <div className="mx-auto mb-7 flex size-16 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03]">
          <LockKeyhole className="size-7 text-[#c4b5fd]" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Private Invite-Only Space
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          This isn&apos;t an open sign-up. Access is limited to invited Google
          accounts. Ask an admin to add your email to the allowlist, then try
          again.
        </p>
        <div className="mt-7 flex flex-col gap-2">
          <Button onClick={onBack} variant="secondary" className="w-full">
            <ArrowLeft className="size-4" />
            Try another account
          </Button>
        </div>
        <div className="mt-8 flex items-center justify-center gap-2 text-[11px] text-white/25">
          <BrandMark className="size-4 rounded-[5px]" />
          Scaat · encrypted by design
        </div>
      </div>
    </div>
  );
}
