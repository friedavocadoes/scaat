import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex size-11 items-center justify-center overflow-hidden rounded-[14px] bg-gradient-to-br from-[#3797F0] via-[#6D5EF0] to-[#7C3AED] shadow-[0_10px_40px_-10px_rgba(55,151,240,0.65)]",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="size-6 text-white" fill="none">
        <path
          d="M7 4.5h10a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 17V7A2.5 2.5 0 0 1 7 4.5Z"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M9 9.25h6M9 12h4.5M9 14.75h3"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="17" cy="7" r="1.4" fill="currentColor" />
      </svg>
      <span className="absolute inset-x-0 -bottom-6 h-10 rounded-full bg-white/20 blur-xl" />
    </div>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("text-[22px] font-semibold tracking-tight", className)}>
      Scaat
    </span>
  );
}
