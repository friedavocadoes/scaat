"use client";

import { motion } from "framer-motion";

const EMOJIS = ["👀", "💀", "🔒"];

export function EmojiBurst({ seed }: { seed: number }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {Array.from({ length: 18 }).map((_, index) => {
        const emoji = EMOJIS[(index + seed) % EMOJIS.length];
        const left = 4 + ((index * 37 + seed * 13) % 92);
        const delay = (index % 6) * 0.045;
        const drift = (index % 2 === 0 ? 1 : -1) * (18 + (index % 4) * 16);
        return (
          <motion.span
            key={`${seed}-${index}`}
            initial={{ opacity: 0, y: 0, scale: 0.4 }}
            animate={{
              opacity: [0, 1, 1, 0],
              y: -(100 + (index % 5) * 36),
              x: drift,
              scale: 1,
              rotate: (index % 2 ? 1 : -1) * (8 + (index % 3) * 6),
            }}
            transition={{
              duration: 1.5,
              delay,
              ease: "easeOut",
            }}
            className="absolute bottom-20 text-2xl"
            style={{ left: `${left}%` }}
          >
            {emoji}
          </motion.span>
        );
      })}
    </div>
  );
}
