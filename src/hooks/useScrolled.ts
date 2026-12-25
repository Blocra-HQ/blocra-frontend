import { useEffect, useState } from "react";

/** True once the window has scrolled past `offset` pixels. Headers use it to
 *  show their border and frosted background only after the page moves. */
export function useScrolled(offset = 4): boolean {
  const [scrolled, setScrolled] = useState(() => typeof window !== "undefined" && window.scrollY > offset);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > offset);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [offset]);
  return scrolled;
}
