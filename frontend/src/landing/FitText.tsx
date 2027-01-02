import { type CSSProperties, type RefObject, useEffect, useRef } from "react";

import "@fontsource-variable/archivo/wdth.css";
import "./fit.css";
import { shareWidth } from "./shareWidth";

const NARROW = 62; // the narrowest and widest the font goes, in percent
const WIDE = 125;

type Glyph = { node: HTMLElement; narrow: number; wide: number };

/**
 * Lines of huge letters that always fill the box from edge to edge. Letters near the pointer get wider and
 * the others make room. This uses the width axis of the Archivo font, so the letters are never distorted.
 */
export function FitText({ lines, pointer }: { lines: string[]; pointer: RefObject<{ x: number; y: number }> }) {
  const box = useRef<HTMLDivElement>(null);
  const key = lines.join("|");

  useEffect(() => {
    const root = box.current!;
    let frame = 0;
    let stopped = false;
    let rows: { node: HTMLElement; glyphs: Glyph[]; size: number; shares: number[]; middle: number }[] = [];
    let width = 0;
    const started = performance.now();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function measure() {
      width = root.clientWidth;
      const sizeOf = (letter: string, stretch: number) => {
        const span = document.createElement("span");
        span.textContent = letter;
        span.style.cssText = `position:absolute;visibility:hidden;font-size:100px;font-stretch:${stretch}%`;
        root.append(span);
        const size = span.getBoundingClientRect().width / 100;
        span.remove();
        return size;
      };
      const gap = parseFloat(getComputedStyle(root).rowGap) || 0;
      const nodes = [...root.querySelectorAll<HTMLElement>("[data-line]")];
      const tallest = (root.clientHeight - gap * (nodes.length - 1)) / nodes.length / 0.7; // capitals are 0.7em tall
      rows = nodes.map((node) => {
        const glyphs = [...node.querySelectorAll<HTMLElement>("[data-glyph]")].map((g) => {
          const space = g.textContent === "\u00a0";
          return {
            node: g,
            narrow: space ? 0.2 : sizeOf(g.textContent!, NARROW),
            wide: space ? 0.3 : sizeOf(g.textContent!, WIDE),
          };
        });
        const size = Math.min(tallest, width / glyphs.reduce((sum, g) => sum + g.narrow, 0));
        node.style.fontSize = `${size}px`;
        node.style.height = `${size * 0.7}px`;
        return { node, glyphs, size, shares: [], middle: 0 };
      });
      const top = root.getBoundingClientRect().top;
      rows.forEach((row) => (row.middle = row.node.getBoundingClientRect().top - top + row.node.clientHeight / 2));
    }

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      const area = root.getBoundingClientRect();
      if (area.bottom < 0) return;
      const time = (now - started) / 1000;
      const x = pointer.current.x - area.left;
      const y = pointer.current.y - area.top;
      rows.forEach((row, line) => {
        const near = Math.max(0, 1 - Math.abs(y - row.middle) / (row.node.clientHeight * 1.6));
        const count = row.glyphs.length;
        const pull = row.glyphs.map((_, i) => {
          const centre = ((i + 0.5) / count) * width;
          const wave = still ? 0 : Math.sin(time * 0.9 + i * 0.75 + line * 1.7) * 0.22;
          return wave + near * 1.5 * Math.exp(-(((centre - x) / (width * 0.16)) ** 2));
        });
        const wanted = shareWidth(pull, row.glyphs.map((g) => g.narrow), row.glyphs.map((g) => g.wide), width / row.size);
        row.glyphs.forEach((glyph, i) => {
          const share = row.shares[i] === undefined || still ? wanted[i] : row.shares[i] + (wanted[i] - row.shares[i]) * 0.14;
          if (Math.abs(share - (row.shares[i] ?? -1)) < 0.0005) return;
          row.shares[i] = share;
          glyph.node.style.fontStretch = `${(NARROW + share * (WIDE - NARROW)).toFixed(2)}%`;
          glyph.node.style.width = `${(glyph.narrow + share * (glyph.wide - glyph.narrow)).toFixed(4)}em`;
        });
      });
    }

    const observer = new ResizeObserver(() => rows.length > 0 && measure());
    document.fonts.load('900 100px "Archivo Variable"').finally(() => {
      if (stopped) return;
      measure();
      root.dataset.ready = "";
      observer.observe(root);
      frame = requestAnimationFrame(draw);
    });
    return () => {
      stopped = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [key, pointer]);

  return (
    <div ref={box} className="lp-fit" aria-hidden>
      {lines.map((line, n) => (
        <div key={`${n}-${line}`} data-line className={`lp-line lp-line-${n}`}>
          {[...line].map((letter, i) => (
            <span key={i} data-glyph style={{ "--i": i } as CSSProperties}>
              {letter === " " ? "\u00a0" : letter}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
