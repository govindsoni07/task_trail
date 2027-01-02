import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";

import { formatStampTime } from "@/lib/camera";
import { FitText } from "./FitText";
import { HeroScene, type Target } from "./heroScene";
import { useMedia } from "./useMedia";

const MAX_PRINTS = 5;
const AUTO_SHOTS = 2; // the page takes the first two photos itself, to show how it works

type Props = { pointer: RefObject<{ x: number; y: number }>; nav: ReactNode; children: ReactNode };

/**
 * Nothing in the scene looks real until you photograph it. The pointer is a phone: a click takes the picture,
 * the thing you caught turns real, and the print lands on the pile. Catch all of them and the headline changes.
 */
export function Hero({ pointer, nav, children }: Props) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const focus = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLParagraphElement>(null);
  const prints = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const [won, setWon] = useState(false);
  const [flat, setFlat] = useState(false);
  const tall = useMedia("(max-aspect-ratio: 1/1)");

  useEffect(() => {
    const hero = section.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scene: HeroScene;
    try {
      scene = new HeroScene(canvas.current!);
    } catch {
      // No WebGL: the headline and the rest of the page still work.
      queueMicrotask(() => setFlat(true));
      return;
    }

    const view = screen.current!.getContext("2d")!;
    const size = { w: 0, h: 0 };
    const at = { x: window.innerWidth * 0.5, y: window.innerHeight * 1.2 };
    const mouse = { x: 0, y: 0 };
    let lastMove = -Infinity; // when the person last moved the pointer over the hero
    let tapped: { x: number; y: number } | null = null; // where a finger asked the phone to go
    let aim: Target | null = null;
    let onAim = 0;
    let autoShots = 0;
    let visible = true;
    let frame = 0;
    let last = performance.now();
    const born = last;

    const observer = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    observer.observe(hero);
    const resizer = new ResizeObserver(() => {
      scene.resize(hero.clientWidth, hero.clientHeight);
      size.w = screen.current!.clientWidth;
      size.h = screen.current!.clientHeight;
      screen.current!.width = size.w * 2;
      screen.current!.height = size.h * 2;
    });
    resizer.observe(hero);

    function shoot() {
      const target = scene.nearest(at.x, at.y, Math.max(size.w, size.h) * 0.42);
      const isNew = target !== null && !target.proven;
      if (target) scene.prove(target.name);
      phone.current!.animate([{ "--flash": 1 }, { "--flash": 0 }] as Keyframe[], { duration: 420, easing: "ease-out" });
      if (!still) phone.current!.firstElementChild!.animate([{ scale: 0.93 }, { scale: 1 }], { duration: 320, easing: "ease-out" });
      dropPrint(target);
      counter.current!.textContent = String(scene.provenCount);
      if (isNew && scene.provenCount === scene.total) setTimeout(() => setWon(true), 700);
    }

    /** Copies what's on the phone's screen onto a paper print and throws it on the pile. */
    function dropPrint(target: Target | null) {
      const print = document.createElement("figure");
      print.className = "lp-print";
      const picture = document.createElement("canvas");
      picture.width = 300;
      picture.height = 360;
      const pen = picture.getContext("2d")!;
      const source = screen.current!;
      const cropped = source.width * 1.2;
      pen.drawImage(source, 0, (source.height - cropped) / 2, source.width, cropped, 0, 0, 300, 360);
      pen.fillStyle = "rgb(11 13 20 / 0.78)";
      pen.fillRect(0, 322, 300, 38);
      pen.fillStyle = "#fff";
      pen.font = '500 13px "Martian Mono Variable", monospace';
      pen.fillText(formatStampTime(new Date()), 12, 346);
      const caption = document.createElement("figcaption");
      caption.textContent = target ? `${target.name}: done` : "of what?";
      caption.dataset.ok = String(Boolean(target));
      print.append(picture, caption);

      const pile = prints.current!;
      pile.append(print);
      while (pile.children.length > MAX_PRINTS) pile.firstElementChild!.remove();
      const home = pile.getBoundingClientRect();
      const top = hero.getBoundingClientRect().top;
      const turn = Math.random() * 26 - 13;
      const shift = Math.random() * 26 - 13;
      const end = `translate(${shift}px, ${shift / 2}px) rotate(${turn}deg)`;
      print.style.transform = end;
      if (still) return;
      const dx = at.x - home.left - home.width / 2;
      const dy = at.y + top - home.top - home.height / 2;
      print.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(1.15)`, opacity: 0 },
          { transform: `translate(${dx}px, ${dy - 40}px) rotate(${-turn}deg) scale(1.3)`, opacity: 1, offset: 0.25 },
          { transform: end, opacity: 1 },
        ],
        { duration: 900, easing: "cubic-bezier(.3,.9,.25,1)" },
      );
    }

    function loop(now: number) {
      frame = requestAnimationFrame(loop);
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible || size.w === 0) return;
      const { top, height, width } = hero.getBoundingClientRect();
      const time = still ? 3 : (now - born) / 1000;
      const steering = now - lastMove < 5000;

      // Where the phone should be: at the pointer, where a finger tapped, or at the next thing to photograph.
      let goal: { x: number; y: number };
      if (tapped) goal = tapped;
      else if (steering) goal = { x: pointer.current.x, y: pointer.current.y - top };
      else {
        if (aim) aim = scene.nearest(aim.x, aim.y);
        if (!aim || aim.proven) aim = scene.unproven() ?? aim;
        goal = aim ?? { x: width * 0.7, y: height * 0.5 };
      }
      const ease = 1 - Math.exp(-delta * (steering ? 14 : tapped ? 9 : 2.6));
      const dx = (goal.x - at.x) * ease;
      const dy = (goal.y - at.y) * ease;
      at.x += dx;
      at.y += dy;

      const close = Math.hypot(goal.x - at.x, goal.y - at.y) < 14;
      if (tapped && close) {
        tapped = null;
        shoot();
      } else if (!steering && !still && aim && !aim.proven && autoShots < AUTO_SHOTS) {
        onAim = close ? onAim + delta : 0;
        if (onAim > 0.9) {
          onAim = 0;
          autoShots++;
          shoot();
        }
      }

      const follow = 1 - Math.exp(-delta * 4);
      mouse.x += ((at.x / width) * 2 - 1 - mouse.x) * follow;
      mouse.y += ((at.y / height) * 2 - 1 - mouse.y) * follow;
      scene.update(time, delta, mouse, Math.min(1, Math.max(0, -top / height)));
      scene.renderPhone(view, at.x, at.y, size.w, size.h);
      scene.render();

      const tilt = (n: number, most: number) => Math.max(-most, Math.min(most, n));
      phone.current!.style.transform = `translate3d(${at.x}px, ${at.y}px, 0) translate(-50%, -50%) rotate(${tilt(dx * 0.5, 14)}deg) rotateY(${tilt(dx * 0.8, 24)}deg) rotateX(${tilt(-dy * 0.8, 24)}deg)`;
      const near = scene.nearest(at.x, at.y, Math.max(size.w, size.h) * 0.42);
      focus.current!.dataset.on = String(Boolean(near));
      if (near) {
        focus.current!.style.transform = `translate(${near.x - at.x}px, ${near.y - at.y}px)`;
        focus.current!.dataset.name = near.proven ? `${near.name} ✓` : `${near.name}?`;
      }
      clock.current!.textContent = `${formatStampTime(new Date()).split(" · ")[1]}\nx ${Math.round(at.x)}  y ${Math.round(at.y)}`;
    }

    function onMove(e: PointerEvent) {
      if (e.pointerType === "touch") return;
      lastMove = (e.target as Element).closest("a, button") ? -Infinity : performance.now();
    }
    function onClick(e: MouseEvent) {
      if ((e.target as Element).closest("a, button")) return;
      const touch = (e as PointerEvent).pointerType === "touch";
      if (touch) tapped = { x: e.clientX, y: e.clientY - hero.getBoundingClientRect().top };
      else shoot();
    }
    function onLeave() {
      lastMove = -Infinity;
    }
    hero.addEventListener("pointermove", onMove);
    hero.addEventListener("pointerleave", onLeave);
    hero.addEventListener("click", onClick);
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resizer.disconnect();
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerleave", onLeave);
      hero.removeEventListener("click", onClick);
      scene.dispose();
    };
  }, [pointer]);

  const lines = won
    ? tall
      ? ["PICS,", "SO IT", "REALLY", "HAPPENED."]
      : ["PICS, SO IT", "REALLY", "HAPPENED."]
    : tall
      ? ["PICS", "OR IT", "DIDN'T", "HAPPEN."]
      : ["PICS OR IT", "DIDN'T", "HAPPEN."];

  return (
    <section ref={section} className="lp-hero" data-flat={flat || undefined}>
      {nav}
      <h1 className="sr-only">Task Trail. Pics or it didn't happen.</h1>
      <FitText lines={lines} pointer={pointer} />
      <canvas ref={canvas} className="lp-scene" aria-hidden />
      <div className="lp-hero-foot">
        {children}
        <p className="lp-count" aria-hidden>
          <span>
            <span ref={counter}>0</span> of 7 proven
          </span>
          <small>Tap anything to prove it.</small>
        </p>
        <div ref={prints} className="lp-pile" aria-hidden />
      </div>
      <div ref={phone} className="lp-phone" aria-hidden>
        <div className="lp-phone-body">
          <canvas ref={screen} />
          <div className="lp-corners" />
          <div ref={focus} className="lp-focus" />
          <p ref={clock} className="lp-phone-stamp" />
          <i className="lp-shutter-dot" />
        </div>
      </div>
    </section>
  );
}
