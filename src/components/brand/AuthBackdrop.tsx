// A quiet, slowly animated background for the sign-in page: rows of small
// linked blocks (ledgers closing), a scan beam that sweeps across them so
// each block brightens as it is "read", and a trend line that draws itself
// from the analysis. Inline SVG in currentColor, so it follows the theme
// and needs no extra request. Very low contrast, faded out behind the card,
// and still for people who prefer reduced motion.
const W = 1440;
const H = 900;
const ROWS = 9;
const COLS = 26;
const SWEEP_S = 9; // one pass of the scan beam, seconds

interface Block {
  x: number;
  y: number;
  w: number;
  o: number;
}

function rows(): Block[][] {
  const out: Block[][] = [];
  for (let r = 0; r < ROWS; r++) {
    const row: Block[] = [];
    const baseY = 60 + r * ((H - 120) / (ROWS - 1));
    const phase = r * 0.7;
    for (let c = 0; c < COLS; c++) {
      const x = -20 + c * (W / (COLS - 2));
      const y = baseY + Math.sin(c * 0.42 + phase) * 22;
      // Deterministic variety: some blocks wider, some fainter.
      const k = (r * 31 + c * 17) % 7;
      row.push({ x, y, w: k === 0 ? 30 : 18, o: k === 3 ? 0.35 : 1 });
    }
    out.push(row);
  }
  return out;
}

const DATA = rows();

// The "result" of the analysis: a gently rising series across the page.
const TREND = Array.from({ length: 24 }, (_, i) => {
  const x = 80 + i * ((W - 160) / 23);
  const y = H * 0.78 - i * 11 - Math.sin(i * 0.9) * 26 - (i % 5 === 0 ? 18 : 0);
  return [x, y] as const;
});
const TREND_D = TREND.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const [TIP_X, TIP_Y] = TREND[TREND.length - 1];

const CSS = `
@keyframes ab-sweep { from { transform: translateX(-220px); } to { transform: translateX(${W + 220}px); } }
@keyframes ab-read { 0%, 100% { opacity: var(--o); } 6% { opacity: 1; } 18% { opacity: var(--o); } }
@keyframes ab-draw { 0% { stroke-dashoffset: 1; } 55%, 100% { stroke-dashoffset: 0; } }
@keyframes ab-tip { 0%, 50% { opacity: 0; } 60%, 92% { opacity: 1; } 100% { opacity: 0; } }
@keyframes ab-pulse { 0%, 100% { r: 5; } 50% { r: 9; } }
.ab-beam { animation: ab-sweep ${SWEEP_S}s linear infinite; }
.ab-block { animation: ab-read ${SWEEP_S}s linear infinite; }
.ab-trend { stroke-dasharray: 1; animation: ab-draw ${SWEEP_S * 2}s ease-in-out infinite; }
.ab-tip { animation: ab-tip ${SWEEP_S * 2}s ease-in-out infinite; }
.ab-tip circle:last-child { animation: ab-pulse 1.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .ab-beam, .ab-tip { display: none; }
  .ab-block, .ab-trend, .ab-tip circle { animation: none; }
  .ab-trend { stroke-dashoffset: 0; }
}
`;

export function AuthBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden text-foreground opacity-[0.12]"
      style={{
        maskImage: "radial-gradient(ellipse 34rem 26rem at 50% 50%, transparent 0%, transparent 45%, black 100%)",
        WebkitMaskImage: "radial-gradient(ellipse 34rem 26rem at 50% 50%, transparent 0%, transparent 45%, black 100%)",
      }}
    >
      <style>{CSS}</style>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="h-full w-full">
        <defs>
          <linearGradient id="ab-beam" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="0.5" stopColor="currentColor" stopOpacity="0.35" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>

        {DATA.map((row, r) => (
          <g key={r}>
            <path
              d={row.map((b, i) => `${i ? "L" : "M"}${(b.x + b.w / 2).toFixed(1)},${b.y.toFixed(1)}`).join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeOpacity="0.5"
            />
            {row.map((b, c) => (
              <rect
                key={c}
                className="ab-block"
                x={b.x}
                y={b.y - 7}
                width={b.w}
                height="14"
                rx="4"
                fill="currentColor"
                style={{
                  // Each block brightens as the beam reaches its x.
                  ["--o" as string]: String(0.45 * b.o),
                  opacity: 0.45 * b.o,
                  animationDelay: `${(((b.x + 220) / (W + 440)) * SWEEP_S - SWEEP_S).toFixed(2)}s`,
                }}
              />
            ))}
          </g>
        ))}

        <rect className="ab-beam" x="-110" y="0" width="220" height={H} fill="url(#ab-beam)" />

        <path className="ab-trend" d={TREND_D} pathLength={1} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <g className="ab-tip">
          <circle cx={TIP_X} cy={TIP_Y} r="5" fill="currentColor" />
          <circle cx={TIP_X} cy={TIP_Y} r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </g>
      </svg>
    </div>
  );
}
