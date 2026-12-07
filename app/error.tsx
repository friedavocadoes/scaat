"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-black px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-full border border-white/[0.06] bg-white/[0.03]">
        <AlertTriangle className="size-5 text-amber-300" />
      </div>
      <div>
        <h1 className="text-lg font-semibold">Something went off-script</h1>
        <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
          The app hit an unexpected error. Your encrypted messages are safe.
        </p>
      </div>
      <Button size="sm" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
