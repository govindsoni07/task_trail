import { Clock, Lock, MapPin, RefreshCw, Smartphone, X, Zap } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

import { useCamera } from "@/hooks/useCamera";
import { formatGps, formatStampTime, type GpsFix, type Stamp, takePhoto } from "@/lib/camera";
import { cn } from "@/lib/utils";

type CameraViewProps = {
  title: string;
  gps: { fix: GpsFix | null; error: string; retry: () => void };
  device: string;
  onPhoto: (blob: Blob, stamp: Stamp) => void;
  onClose: () => void;
};

/** Full-screen live camera. The shutter works only once the camera and the GPS are both ready. */
export function CameraView({ title, gps, device, onPhoto, onClose }: CameraViewProps) {
  const { videoRef, track, error, restart, flip } = useCamera();
  const [playing, setPlaying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const now = useClock();
  const ready = Boolean(track) && playing && gps.fix !== null;

  async function handleShutter() {
    if (!ready || saving || !gps.fix || !videoRef.current) return;
    setSaving(true);
    setSaveError("");
    const stamp = { ...gps.fix, capturedAt: new Date(), device };
    try {
      onPhoto(await takePhoto(videoRef.current, stamp), stamp);
    } catch {
      setSaveError("That photo couldn't be saved. Take it again.");
      setSaving(false);
    }
  }

  const problem = error || gps.error || saveError;

  return (
    <div className="dark fixed inset-0 z-20 flex flex-col justify-between bg-black text-white">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onPlaying={() => setPlaying(true)}
        onEmptied={() => setPlaying(false)}
        className="absolute inset-0 size-full object-cover"
      />

      <div className="relative flex flex-col items-center gap-4 p-4">
        <div className="flex w-full items-center justify-between gap-3">
          <RoundButton label="Close the camera" onClick={onClose}>
            <X className="size-5" />
          </RoundButton>
          <h1 className="truncate rounded-full bg-black/60 px-4 py-2 text-sm font-medium">{title}</h1>
          <Flash key={track?.id} track={track} />
        </div>
        <p role="status" className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-sm">
          <span className={cn("size-2 rounded-full", gps.fix ? "bg-status-approved" : "bg-status-review")} />
          {gps.fix ? `GPS locked · ±${Math.round(gps.fix.accuracy)} m` : gps.error ? "No GPS" : "Finding your location…"}
        </p>
      </div>

      <div className="relative flex flex-col gap-4 bg-linear-to-t from-black/80 to-transparent p-4">
        {problem && (
          <div role="alert" className="mx-auto flex w-full max-w-md flex-col gap-2 rounded-xl bg-black/80 p-4 text-sm">
            {problem}
            {(error || gps.error) && (
              <button
                type="button"
                className="w-fit font-medium text-link underline underline-offset-4"
                onClick={() => {
                  if (error) restart();
                  if (gps.error) gps.retry();
                }}
              >
                Try again
              </button>
            )}
          </div>
        )}
        <ul className="mx-auto flex w-full max-w-md flex-col gap-1.5 rounded-xl bg-black/60 p-3.5 font-mono text-xs">
          <StampLine icon={<MapPin />}>{gps.fix ? formatGps(gps.fix) : "Waiting for GPS"}</StampLine>
          <StampLine icon={<Clock />}>{formatStampTime(now)}</StampLine>
          <StampLine icon={<Smartphone />}>{device}</StampLine>
        </ul>
        <div className="mx-auto grid w-full max-w-md grid-cols-3 items-center">
          <span className="text-xs text-white/80" aria-live="polite">
            {ready || problem ? "" : !track || !playing ? "Allow the camera to take a photo." : "Allow location to take a photo."}
          </span>
          <button
            type="button"
            aria-label="Take photo"
            disabled={!ready || saving}
            onClick={handleShutter}
            className="size-20 justify-self-center rounded-full border-4 border-white bg-white bg-clip-content p-1.5 outline-none focus-visible:ring-4 focus-visible:ring-ring active:scale-95 disabled:opacity-40"
          />
          <span className="justify-self-end">
            <RoundButton label="Switch camera" onClick={flip}>
              <RefreshCw className="size-5" />
            </RoundButton>
          </span>
        </div>
        <p className="flex items-center justify-center gap-2 text-xs text-white/80">
          <Lock className="size-3.5" /> In-app camera only. Gallery uploads are off.
        </p>
      </div>
    </div>
  );
}

/** Many phones have a light the browser can turn on. Without one, this leaves an empty space. */
function Flash({ track }: { track: MediaStreamTrack | null }) {
  const [on, setOn] = useState(false);
  const capabilities = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
  if (!track || !capabilities?.torch) return <span className="size-11 shrink-0" />;

  async function toggle() {
    try {
      await track!.applyConstraints({ advanced: [{ torch: !on } as MediaTrackConstraintSet] });
      setOn(!on);
    } catch {
      // The phone refused, for example because the battery is low. The photo still works without it.
    }
  }

  return (
    <RoundButton label={on ? "Turn the light off" : "Turn the light on"} onClick={toggle}>
      <Zap className={cn("size-5", on && "fill-current")} />
    </RoundButton>
  );
}

function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-black/60 outline-none hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </button>
  );
}

function StampLine({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 [&_svg]:size-3.5 [&_svg]:shrink-0">
      {icon} {children}
    </li>
  );
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}
