import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/martian-mono";
import { ShieldCheck } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { FitText } from "@/landing/FitText";
import { Hero } from "@/landing/Hero";
import "@/landing/landing.css";
import { Anatomy, Approval, Chain, Excuses, People } from "@/landing/sections";
import { type Shots, takeShots } from "@/landing/shots";
import { useScrollStory } from "@/landing/useScrollStory";

/** The public home page at "/". */
export default function LandingPage() {
  const { session } = useAuth();
  const root = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: -9999, y: -9999 });
  const [shots, setShots] = useState<Shots>({});
  useScrollStory(root);

  useEffect(() => {
    const move = (e: PointerEvent) => (pointer.current = { x: e.clientX, y: e.clientY });
    window.addEventListener("pointermove", move);
    // The photos further down are taken a moment later, so the top of the page appears first.
    const timer = setTimeout(() => setShots(takeShots()), 600);
    return () => {
      window.removeEventListener("pointermove", move);
      clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={root} className="lp">
      <Hero
        pointer={pointer}
        nav={
          <header className="lp-nav">
            <Link to="/" className="lp-logo">
              <ShieldCheck aria-hidden /> Task Trail
            </Link>
            <nav aria-label="Account">
              {session ? (
                <Link to="/app" className="lp-pill">
                  Open app
                </Link>
              ) : (
                <>
                  <Link to="/login">Log in</Link>
                  <Link to="/register" className="lp-pill">
                    Create account
                  </Link>
                </>
              )}
            </nav>
          </header>
        }
      >
        <p className="lp-pitch">
          Hand out a job. Get a live photo back. Say yes or no. <strong>Task Trail is the to-do list that asks for proof.</strong>
        </p>
      </Hero>
      <Excuses />
      <Anatomy shots={shots} />
      <Approval shots={shots} />
      <Chain />
      <People shots={shots} />
      <Finale pointer={pointer} to={session ? "/app" : "/register"} />
    </div>
  );
}

const BLADES = [0, 1, 2, 3, 4, 5, 6, 7];

/** The last thing on the page is a shutter button. Pressing it closes the shutter over the whole screen. */
function Finale({ pointer, to }: { pointer: RefObject<{ x: number; y: number }>; to: string }) {
  const navigate = useNavigate();
  const [closing, setClosing] = useState(false);
  const label = to === "/app" ? "Open app" : "Start now";

  function start() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return navigate(to);
    setClosing(true);
    setTimeout(() => navigate(to), 750);
  }

  return (
    <footer className="lp-finale">
      <h2 className="sr-only">Your turn.</h2>
      <FitText lines={["YOUR TURN."]} pointer={pointer} />
      <div className="lp-finale-row">
        <ol>
          <li>Name your workspace.</li>
          <li>Send your people a link.</li>
          <li>Ask for a photo.</li>
        </ol>
        <button type="button" className="lp-shutter" onClick={start} disabled={closing}>
          <svg viewBox="-100 -100 200 200" aria-hidden>
            {BLADES.map((i) => (
              <g key={i} transform={`rotate(${i * 45})`}>
                <rect className="lp-blade" x="-130" y="-160" width="260" height="120" />
              </g>
            ))}
          </svg>
          <span>{label}</span>
        </button>
        <p>Nothing to install. It runs in your browser.</p>
      </div>
      <p className="lp-credits">
        <span>Task Trail</span>
        <span>Made in Pune by Raunak and Govind</span>
        <Link to="/login">Log in</Link>
      </p>
      {closing && <div className="lp-iris" aria-hidden />}
    </footer>
  );
}
