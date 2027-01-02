import { useEffect, useRef } from "react";

import { HeroScene, type Place } from "./heroScene";
import type { ObjectName } from "./objects";

const tilt: [number, number, number] = [0.25, 0.4, -0.2];
const LAYOUTS: Partial<Record<ObjectName, Place>>[] = [
  {
    tap: { x: -0.3, y: 0.24, z: 1, size: 1.3, tilt },
    bulb: { x: 0.42, y: -0.3, z: 1, size: 1.35, tilt: [0.2, 0, -0.45] },
  },
  {
    bucket: { x: -0.42, y: 0.28, z: 1, size: 0.9, tilt },
    bulb: { x: 0.52, y: 0.3, z: 0, size: 0.95, tilt: [0.2, 0, -0.45] },
    plant: { x: 0.34, y: -0.42, z: 2, size: 1, tilt: [0.25, 0.2, 0.2] },
    tap: { x: -0.42, y: -0.42, z: 1, size: 0.9, tilt: [0.15, 0.5, 0.12] },
  },
];

/** Floating objects beside the login forms. One turns real for every field that is filled in. */
export default function AuthScene({ fields, filled }: { fields: number; filled: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HeroScene>(null);
  const places = LAYOUTS[fields > 2 ? 1 : 0];

  useEffect(() => {
    const node = canvas.current!;
    const box = node.parentElement!;
    let made: HeroScene;
    try {
      made = new HeroScene(node, places);
    } catch {
      return; // no WebGL: the big letters are enough
    }
    scene.current = made;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mouse = { x: 0, y: 0 };
    const goal = { x: 0, y: 0 };
    let frame = 0;
    let last = performance.now();

    const resizer = new ResizeObserver(() => box.clientWidth > 0 && made.resize(box.clientWidth, box.clientHeight));
    resizer.observe(box);
    const move = (e: PointerEvent) => {
      goal.x = (e.clientX / window.innerWidth) * 2 - 1;
      goal.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move);

    function loop(now: number) {
      frame = requestAnimationFrame(loop);
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      mouse.x += (goal.x - mouse.x) * 0.06;
      mouse.y += (goal.y - mouse.y) * 0.06;
      made.update(still ? 3 : now / 1000, delta, still ? { x: 0, y: 0 } : mouse, 0);
      made.render();
    }
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      resizer.disconnect();
      window.removeEventListener("pointermove", move);
      made.dispose();
      scene.current = null;
    };
  }, [places]);

  useEffect(() => scene.current?.proveFirst(Math.round((filled / fields) * Object.keys(places).length)), [filled, fields, places]);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 z-2 size-full" />;
}
