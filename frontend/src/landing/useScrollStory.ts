import { type RefObject, useEffect } from "react";

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Drives every section marked with data-scroll from one loop. Each gets:
 *   --p        how far through it the reader is, 0 to 1, smoothed
 *   data-sN    switched on once step N is reached, when it has data-steps
 * "pin" sections are taller than the screen and count while their content is stuck. "pass" ones count
 * from when they come into view until they leave.
 */
export function useScrollStory(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const page = root.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sections = [...page.querySelectorAll<HTMLElement>("[data-scroll]")].map((node) => ({ node, p: -1, step: -1 }));
    let frame = 0;
    let lastY = window.scrollY;
    let speed = 0;

    function tick() {
      frame = requestAnimationFrame(tick);
      const screen = window.innerHeight;
      speed += (window.scrollY - lastY - speed) * 0.12;
      lastY = window.scrollY;
      if (!still) page.style.setProperty("--v", Math.max(-1, Math.min(1, speed / 60)).toFixed(3));

      for (const section of sections) {
        const { top, bottom, height } = section.node.getBoundingClientRect();
        const first = section.p < 0;
        if (!first && (bottom < -screen || top > screen * 2)) continue;
        const target = section.node.dataset.scroll === "pin" ? clamp(-top / (height - screen)) : clamp((screen - top) / (screen + height));
        const next = first || still ? target : section.p + (target - section.p) * 0.12;
        if (Math.abs(next - section.p) > 0.0002) {
          section.p = next;
          section.node.style.setProperty("--p", next.toFixed(4));
        }
        const steps = Number(section.node.dataset.steps);
        if (!steps) continue;
        const step = Math.min(steps - 1, Math.floor(target * steps));
        if (step === section.step) continue;
        section.step = step;
        section.node.dataset.step = String(step);
        for (let i = 1; i < steps; i++) section.node.toggleAttribute(`data-s${i}`, step >= i);
      }
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [root]);
}
