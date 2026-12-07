import { BrandMark } from "@/components/brand";

export function SplashLoader({ label = "Opening your space" }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background">
      <div className="relative">
        <div className="absolute inset-0 -z-10 rounded-full bg-[#3797F0]/30 blur-3xl" />
        <BrandMark className="size-14 rounded-2xl" />
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-1.5 rounded-full bg-[#3797F0] animate-typing-dot"
              style={{ animationDelay: `${i * 140}ms` }}
            />
          ))}
        </span>
        {label}
      </div>
    </div>
  );
}

export function InlineLoader({ className }: { className?: string }) {
  return (
    <span className={className} role="status" aria-label="Loading">
      <span className="flex items-center gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-1.5 rounded-full bg-current animate-typing-dot"
            style={{ animationDelay: `${i * 140}ms` }}
          />
        ))}
      </span>
    </span>
  );
}
