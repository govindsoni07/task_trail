import { Check, Lock, MapPin } from "lucide-react";
import { type CSSProperties, useState } from "react";

import { formatStampTime } from "@/lib/camera";
import type { Shots } from "./shots";

const EXCUSES = ["Almost done", "Did it yesterday", "On my way", "Ask the other guy", "My phone died", "You didn't see it?"];

/** Every excuse gets crossed out as you scroll past it. */
export function Excuses() {
  return (
    <section className="lp-excuses" data-scroll="pass" aria-labelledby="excuses">
      <h2 id="excuses" className="lp-lead">
        You've heard them all.
      </h2>
      <ul>
        {EXCUSES.map((text, i) => (
          <li key={text} style={{ "--i": i, "--dir": i % 2 ? -1 : 1 } as CSSProperties}>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      <p className="lp-lead lp-right">So stop asking. Get a photo.</p>
    </section>
  );
}

const QUESTIONS = [
  { ask: "One photo.", answer: "It answers everything you'd otherwise have to ask." },
  { ask: "Where?", answer: "The phone's GPS position is saved with the picture." },
  { ask: "When?", answer: "Down to the second, at the moment the shutter was pressed." },
  { ask: "On what?", answer: "The phone that took it is written on it too." },
  { ask: "By who?", answer: "Everyone has their own login, so every photo has a name." },
  { ask: "For real?", answer: "Live camera only. An old photo from the gallery can't be used." },
];

/** A proof photo comes apart into the things it records, then snaps back together. */
export function Anatomy({ shots }: { shots: Shots }) {
  const [now] = useState(() => formatStampTime(new Date()).split(" · "));
  return (
    <section className="lp-anatomy" data-scroll="pin" data-steps={QUESTIONS.length} aria-label="What a proof photo records">
      <div className="lp-pin">
        <div className="lp-stage" aria-hidden>
          <div className="lp-layers">
            <div className="lp-layer lp-layer-photo" style={{ "--z": 0 } as CSSProperties}>
              {shots.tap && <img src={shots.tap} alt="" />}
            </div>
            <div className="lp-layer lp-layer-place" style={{ "--z": 1 } as CSSProperties}>
              <svg viewBox="0 0 300 400" preserveAspectRatio="none">
                <path d="M0 90 120 60 300 130M60 0 90 190 40 400M190 0 170 150 250 400M0 270 130 230 300 300" />
                <circle cx="150" cy="190" r="34" />
                <circle cx="150" cy="190" r="74" />
              </svg>
              <MapPin />
              <b>18.5204° N</b>
              <b>73.8567° E</b>
            </div>
            <div className="lp-layer lp-layer-time" style={{ "--z": 2 } as CSSProperties}>
              <strong>{now[1].split(/[: ]/).slice(0, 3).map((part) => <span key={part + now[0]}>{part.padStart(2, "0")}</span>)}</strong>
              <b>{now[0]}</b>
            </div>
            <div className="lp-layer lp-layer-device" style={{ "--z": 3 } as CSSProperties}>
              <i />
              <b>Android phone</b>
            </div>
            <div className="lp-layer lp-layer-name" style={{ "--z": 4 } as CSSProperties}>
              <strong>Amit</strong>
              <b>try 1 of 3</b>
            </div>
          </div>
        </div>
        <ol className="lp-questions">
          {QUESTIONS.map(({ ask, answer }, i) => (
            <li key={ask} data-at={i}>
              <h3>{ask}</h3>
              <p>{answer}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const BEATS = [
  { title: "Two people look at it.", text: "A photo isn't done until both of them say so." },
  { title: "Not good enough?", text: "It goes straight back, with the reason written on it." },
  { title: "Try again.", text: "A new photo. The old one stays on record." },
  { title: "Supervisor says yes.", text: "First stamp. It moves up to the manager." },
  { title: "Manager says yes.", text: "Second stamp. Now it's done, and nobody can say it isn't." },
];

/** Stamps slam onto a photo: rejected, sent again, approved twice. */
export function Approval({ shots }: { shots: Shots }) {
  return (
    <section className="lp-approval" data-scroll="pin" data-steps={BEATS.length} aria-label="How a photo gets approved">
      <div className="lp-pin">
        <ol className="lp-beats">
          {BEATS.map(({ title, text }, i) => (
            <li key={title} data-at={i}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        <div className="lp-desk" aria-hidden>
          <figure className="lp-proof lp-proof-old">
            {shots.tapClose && <img src={shots.tapClose} alt="" />}
            <figcaption>Fix the kitchen tap · try 1</figcaption>
            <b className="lp-stamp lp-stamp-no">Rejected</b>
            <em>Too close. Show the whole tap.</em>
          </figure>
          <figure className="lp-proof lp-proof-new">
            {shots.tap && <img src={shots.tap} alt="" />}
            <figcaption>Fix the kitchen tap · try 2</figcaption>
            <b className="lp-stamp lp-stamp-one">Approved</b>
            <b className="lp-stamp lp-stamp-two">Done</b>
          </figure>
        </div>
      </div>
    </section>
  );
}

const CHAIN = ["Drain the tank", "Scrub it clean", "Fill it up"];

/** Each job opens up only when the one before it is approved. */
export function Chain() {
  return (
    <section className="lp-chain" data-scroll="pin" data-steps={4} aria-labelledby="chain">
      <div className="lp-pin">
        <h2 id="chain" className="lp-lead">
          The next job stays locked until this one is proven.
        </h2>
        <ol>
          {CHAIN.map((job, i) => (
            <li key={job} data-at={i}>
              <span className="lp-chain-icon">
                <Lock />
                <Check />
              </span>
              <span className="lp-chain-job">{job}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const PEOPLE = [
  { who: "Landlords", line: "The tap is fixed. Here's the tap.", shot: "tap" },
  { who: "Flatmates", line: "Whose turn was it? There's a photo.", shot: "bucket" },
  { who: "Shop owners", line: "Lights on, shutters up, nine sharp.", shot: "bulb" },
  { who: "Painters", line: "Second coat is on. Look.", shot: "roller" },
  { who: "Plant parents", line: "Watered while you were away.", shot: "plant" },
  { who: "Site crews", line: "Area closed off before anyone walks in.", shot: "cone" },
] satisfies { who: string; line: string; shot: keyof Shots }[];

export function People({ shots }: { shots: Shots }) {
  const [active, setActive] = useState(0);
  return (
    <section className="lp-people" aria-labelledby="people">
      <h2 id="people" className="lp-lead">
        For anyone who has ever asked “is it done?”
      </h2>
      <div className="lp-people-grid">
        <ul>
          {PEOPLE.map(({ who, line, shot }, i) => (
            <li key={who} data-active={i === active || undefined} onPointerEnter={() => setActive(i)}>
              {shots[shot] && <img src={shots[shot]} alt="" />}
              <h3>{who}</h3>
              <p>{line}</p>
            </li>
          ))}
        </ul>
        <div className="lp-people-print" aria-hidden>
          {PEOPLE.map(({ who, shot }, i) => (
            <figure key={who} data-active={i === active || undefined} style={{ "--turn": `${(i % 2 ? 1 : -1) * (3 + i)}deg` } as CSSProperties}>
              {shots[shot] && <img src={shots[shot]} alt="" />}
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
