// Counts a figure up from zero (or from its last value) when it appears or
// changes. Text such as "1,234", "82.5%" or "0.2044 XLM" keeps its format;
// anything without a number is shown as is. Off with reduced motion.
import { useEffect, useRef, useState } from "react";

const NUMBER = /-?[\d,]*\.?\d+/;

function parse(text: string) {
  const m = text.match(NUMBER);
  if (!m || m.index === undefined) return null;
  const raw = m[0];
  const value = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  const decimals = raw.includes(".") ? raw.split(".")[1].length : 0;
  return { value, decimals, commas: raw.includes(","), before: text.slice(0, m.index), after: text.slice(m.index + raw.length) };
}

export function AnimatedNumber({ value, duration = 700 }: { value: string | number; duration?: number }) {
  const text = String(value);
  const target = parse(text);
  const [shown, setShown] = useState(text);
  const from = useRef(0);

  useEffect(() => {
    if (!target || document.documentElement.classList.contains("reduce-motion")) {
      setShown(text);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const v = begin + (target.value - begin) * eased;
      const formatted = target.commas || Math.abs(target.value) >= 1000
        ? v.toLocaleString(undefined, { minimumFractionDigits: target.decimals, maximumFractionDigits: target.decimals })
        : v.toFixed(target.decimals);
      setShown(`${target.before}${formatted}${target.after}`);
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = target.value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return <span className="tabular-nums">{shown}</span>;
}
