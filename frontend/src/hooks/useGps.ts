import { useEffect, useState } from "react";

import type { GpsFix } from "@/lib/camera";

const DENIED = "Location is blocked. Allow location for this site in your browser settings, then try again.";
const NOT_FOUND = "Can't find your location. Turn on GPS, or move somewhere with a clearer view of the sky.";

/** Follows the phone's location. `fix` is null until the first location arrives. */
export function useGps() {
  const [fix, setFix] = useState<GpsFix | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setFix({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
        setError("");
      },
      ({ code }) => {
        const denied = code === GeolocationPositionError.PERMISSION_DENIED;
        if (denied) setFix(null);
        setError(denied ? DENIED : NOT_FOUND);
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 5_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [attempt]);

  function retry() {
    setError("");
    setAttempt((n) => n + 1);
  }

  return { fix, error, retry };
}
