import { Clock, MapPin } from "lucide-react";
import { useState } from "react";

import { formatGps, formatStampTime } from "@/lib/camera";
import type { Submission } from "@/lib/proofs";
import { cn } from "@/lib/utils";

type Photo = Submission["photos"][number];

const gpsOf = (photo: Photo) => ({ lat: photo.gps_lat, lng: photo.gps_lng, accuracy: photo.gps_accuracy_m });

/** One big photo with its GPS and time, and small ones to switch between. */
export function ProofPhotos({ photos, onReload }: { photos: Photo[]; onReload: () => void }) {
  const [index, setIndex] = useState(0);
  const photo = photos[index];
  const taken = formatStampTime(new Date(photo.captured_at));

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <figure className="flex-1 overflow-hidden rounded-2xl border bg-black text-white">
        <BigPhoto key={photo.url} photo={photo} label={`Photo ${index + 1}, taken ${taken}`} onReload={onReload} />
        <figcaption className="flex flex-col gap-1.5 bg-black/60 p-3.5 font-mono text-xs [&_svg]:size-3.5 [&_svg]:shrink-0">
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${photo.gps_lat},${photo.gps_lng}`}
            target="_blank"
            rel="noreferrer"
            className="flex w-fit items-center gap-2 underline underline-offset-4"
          >
            <MapPin /> {formatGps(gpsOf(photo))}
          </a>
          <span className="flex items-center gap-2">
            <Clock /> {taken}
          </span>
        </figcaption>
      </figure>

      {photos.length > 1 && (
        <div className="flex gap-3 sm:w-20 sm:flex-col">
          {photos.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className={cn(
                "aspect-square w-14 overflow-hidden rounded-xl border-2 bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-full",
                i === index && "border-primary",
              )}
            >
              {p.url && <img src={p.url} alt="" className="size-full object-cover" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function BigPhoto({ photo, label, onReload }: { photo: Photo; label: string; onReload: () => void }) {
  const [failed, setFailed] = useState(false);
  if (photo.url && !failed) {
    return (
      <img src={photo.url} alt={label} onError={() => setFailed(true)} className="max-h-[60dvh] w-full object-contain" />
    );
  }
  return (
    <p role="alert" className="grid min-h-60 place-content-center gap-2 p-6 text-center text-sm">
      This photo can't be loaded right now.
      <button type="button" onClick={onReload} className="text-link underline underline-offset-4">
        Try again
      </button>
    </p>
  );
}
