import { useEffect, useRef, useState } from "react";

import { cameraErrorMessage, type Facing, openCamera } from "@/lib/camera";

/** Shows the live camera in `videoRef` while the component is on screen, and turns it off after. */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<Facing>("environment");
  const [attempt, setAttempt] = useState(0);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    const stop = (s?: MediaStream) => s?.getTracks().forEach((t) => t.stop());

    openCamera(facing)
      .then((opened) => {
        if (closed) return stop(opened); // the screen was closed while the permission box was open
        stream = opened;
        videoRef.current!.srcObject = opened;
        const video = opened.getVideoTracks()[0];
        // Phones turn the camera off when the app goes to the background.
        video.addEventListener("ended", () => {
          setTrack(null);
          setError("The camera was turned off. Try again.");
        });
        setTrack(video);
      })
      .catch((e) => !closed && setError(cameraErrorMessage(e)));

    return () => {
      closed = true;
      stop(stream);
    };
  }, [facing, attempt]);

  function restart() {
    setTrack(null);
    setError("");
    setAttempt((n) => n + 1);
  }

  function flip() {
    restart();
    setFacing(facing === "environment" ? "user" : "environment");
  }

  return { videoRef, track, error, restart, flip };
}
