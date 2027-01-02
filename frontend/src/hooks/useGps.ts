import { useEffect, useState } from "react";

import type { GpsFix } from "@/lib/camera";

const DENIED = "Location is blocked. Allow location for this site in your browser settings, then try again.";
const NOT_FOUND =
  "Can't find your location. Turn on location in your device settings and connect to Wi-Fi, or move somewhere with a clearer view of the sky.";

/**
 * Follows the device's location. `fix` is null until the first location arrives.
 * Phones answer from GPS. Laptops have no GPS, so after one failed try this asks for the Wi-Fi location instead.
 */
export function useGps() {
  const [fix, setFix] = useState<GpsFix | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [precise, setPrecise] = useState(true);

  useEffect(() => {
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setFix({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
        setError("");
      },
      ({ code }) => {
        if (code === GeolocationPositionError.PERMISSION_DENIED) {
          setFix(null);
          setError(DENIED);
        } else if (precise) {
          setPrecise(false);
        } else {
          setError(NOT_FOUND);
        }
      },
      precise
        ? { enableHighAccuracy: true, timeout: 10_000, maximumAge: 5_000 }
        : { enableHighAccuracy: false, timeout: 20_000, maximumAge: 60_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [attempt, precise]);

  function retry() {
    setError("");
    setPrecise(true);
    setAttempt((n) => n + 1);
  }

  return { fix, error, retry };
}
