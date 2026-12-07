"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import type { EmojiMartData } from "@emoji-mart/data";

import { Skeleton } from "@/components/ui/skeleton";

const Picker = dynamic(
  () => import("@emoji-mart/react").then((module) => module.default),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-8 gap-2 p-3">
        {Array.from({ length: 40 }).map((_, index) => (
          <Skeleton key={index} className="size-7 rounded-md" />
        ))}
      </div>
    ),
  },
);

function PickerSkeleton() {
  return (
    <div className="grid grid-cols-8 gap-2 p-3">
      {Array.from({ length: 40 }).map((_, index) => (
        <Skeleton key={index} className="size-7 rounded-md" />
      ))}
    </div>
  );
}

export function EmojiPicker({
  onSelect,
  perLine = 8,
  maxFrequentRows = 2,
}: {
  onSelect: (emoji: string) => void;
  perLine?: number;
  maxFrequentRows?: number;
}) {
  // Emoji data is ~1 MB of JSON; load it only when a picker actually opens.
  const [data, setData] = React.useState<EmojiMartData | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    void import("@emoji-mart/data").then((module) => {
      if (!cancelled) {
        setData(module.default as unknown as EmojiMartData);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data) return <PickerSkeleton />;

  return (
    <Picker
      data={data}
      theme="dark"
      previewPosition="none"
      skinTonePosition="none"
      searchPosition="none"
      navPosition="bottom"
      perLine={perLine}
      maxFrequentRows={maxFrequentRows}
      emojiSize={22}
      emojiButtonSize={32}
      onEmojiSelect={(emoji: { native?: string }) => {
        if (emoji.native) onSelect(emoji.native);
      }}
    />
  );
}
