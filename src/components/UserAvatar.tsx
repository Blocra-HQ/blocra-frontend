// Avatars: the picture a user uploaded, or one generated from a seed (their
// account id, wallet or email, plus an optional "shuffle" seed from
// Settings). Generated avatars are a symmetric 5×5 pattern of rounded blocks
// in two colours, matching the logo; the same seed always gives the same one.
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { API_CONFIG } from "@/config/api";

/** FNV-1a: a small, stable string hash. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A deterministic pseudo-random sequence from a seed (mulberry32). */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface AvatarDesign {
  from: string;
  to: string;
  background: string;
  cells: boolean[];
}

export function avatarDesign(seed: string): AvatarDesign {
  const next = rng(hash(seed || "blocra"));
  const hue = Math.floor(next() * 360);
  const shift = 40 + Math.floor(next() * 80);
  const cells: boolean[] = [];
  // Left three columns are random; the right two mirror them.
  const half: boolean[][] = Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => next() > 0.45));
  // Never empty: keep the centre column's middle block.
  half[2][2] = true;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) cells.push(half[row][col < 3 ? col : 4 - col]);
  }
  return {
    from: `hsl(${hue} 75% 58%)`,
    to: `hsl(${(hue + shift) % 360} 70% 50%)`,
    background: `hsl(${hue} 35% 14%)`,
    cells,
  };
}

export function GeneratedAvatar({ seed, className }: { seed: string; className?: string }) {
  const d = useMemo(() => avatarDesign(seed), [seed]);
  const id = useMemo(() => `av-${hash(seed).toString(36)}`, [seed]);
  return (
    <svg viewBox="0 0 40 40" className={className} role="img" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={d.from} />
          <stop offset="1" stopColor={d.to} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" fill={d.background} />
      {d.cells.map((on, i) =>
        on ? <rect key={i} x={5 + (i % 5) * 6.2} y={5 + Math.floor(i / 5) * 6.2} width="5.2" height="5.2" rx="1.3" fill={`url(#${id})`} /> : null,
      )}
    </svg>
  );
}

/** URL of an uploaded picture: absolute, or a path on the backend. */
function pictureUrl(picture?: string | null): string | null {
  if (!picture) return null;
  if (/^(https?:|data:|blob:)/.test(picture)) return picture;
  return `${API_CONFIG.baseUrl}/${picture.replace(/^\/+/, "")}`;
}

const SIZES = { xs: "h-6 w-6", sm: "h-8 w-8", md: "h-10 w-10", lg: "h-16 w-16", xl: "h-24 w-24" } as const;

export function UserAvatar({
  seed,
  picture,
  size = "md",
  className,
}: {
  seed: string;
  picture?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  // "generated:<seed>" is a generated avatar chosen in Settings.
  const chosen = picture?.startsWith("generated:") ? picture.slice("generated:".length) : null;
  const url = chosen ? null : pictureUrl(picture);
  return (
    <span className={cn("relative inline-block shrink-0 overflow-hidden rounded-full ring-1 ring-border bg-muted", SIZES[size], className)}>
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <GeneratedAvatar seed={chosen || seed} className="h-full w-full" />
      )}
    </span>
  );
}
