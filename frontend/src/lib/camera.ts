export type Facing = "environment" | "user";

export type GpsFix = { lat: number; lng: number; accuracy: number };

/** Where, when and with which phone a photo was taken. */
export type Stamp = GpsFix & { capturedAt: Date; device: string };

const LONGEST_SIDE = 1600; // enough detail for a reviewer, and well under the API's 5 MB limit
const JPEG_QUALITY = 0.85;

/** "18.5204° N, 73.8567° E · ±6 m" */
export function formatGps({ lat, lng, accuracy }: GpsFix): string {
  const degrees = (value: number, plus: string, minus: string) =>
    `${Math.abs(value).toFixed(4)}° ${value < 0 ? minus : plus}`;
  return `${degrees(lat, "N", "S")}, ${degrees(lng, "E", "W")} · ±${Math.round(accuracy)} m`;
}

/** "29 Nov 2026 · 11:42:08 AM" */
export function formatStampTime(date: Date): string {
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });
  return `${day} · ${time}`;
}

export function openCamera(facing: Facing): Promise<MediaStream> {
  if (!navigator.mediaDevices) {
    return Promise.reject(new DOMException("", "SecurityError")); // browsers hide the camera on http pages
  }
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  });
}

export function cameraErrorMessage(error: unknown): string {
  switch (error instanceof DOMException ? error.name : "") {
    case "NotAllowedError":
      return "Camera access is blocked. Allow the camera for this site in your browser settings, then try again.";
    case "NotFoundError":
      return "No camera was found on this device.";
    case "NotReadableError":
      return "Another app is using the camera. Close it, then try again.";
    case "SecurityError":
      return "The camera only works on a secure (https) address.";
    default:
      return "The camera couldn't start. Try again.";
  }
}

/** Saves the current video frame as a JPEG, with the stamp written on the picture itself. */
export function takePhoto(video: HTMLVideoElement, stamp: Stamp): Promise<Blob> {
  const scale = Math.min(1, LONGEST_SIDE / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const context = canvas.getContext("2d")!;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  drawStamp(context, [formatGps(stamp), formatStampTime(stamp.capturedAt), stamp.device]);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The photo couldn't be saved."))),
      "image/jpeg",
      JPEG_QUALITY,
    ),
  );
}

function drawStamp(context: CanvasRenderingContext2D, lines: string[]) {
  const { width, height } = context.canvas;
  const longest = Math.max(...lines.map((line) => line.length));
  // Monospace letters are about 0.6 as wide as they are tall, so this always fits the picture.
  const size = Math.min(height * 0.035, width / (longest * 0.6 + 2));
  const lineHeight = size * 1.5;
  const band = lineHeight * lines.length + size;
  context.fillStyle = "rgba(11, 13, 20, 0.7)";
  context.fillRect(0, height - band, width, band);
  context.fillStyle = "#ffffff";
  context.font = `${size}px monospace`;
  context.textBaseline = "middle";
  lines.forEach((line, i) => context.fillText(line, size, height - band + size / 2 + lineHeight * (i + 0.5)));
}
