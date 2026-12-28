import { describe, expect, it } from "vitest";

import { cameraErrorMessage, formatGps, formatStampTime } from "./camera";

describe("formatGps", () => {
  it("shows the hemisphere and the accuracy", () => {
    expect(formatGps({ lat: 18.52041, lng: 73.85674, accuracy: 6.4 })).toBe("18.5204° N, 73.8567° E · ±6 m");
    expect(formatGps({ lat: -33.8688, lng: -70.5, accuracy: 12 })).toBe("33.8688° S, 70.5000° W · ±12 m");
  });
});

describe("formatStampTime", () => {
  it("includes the seconds", () => {
    expect(formatStampTime(new Date(2026, 10, 29, 11, 42, 8))).toMatch(/^29 Nov 2026 · 11:42:08\sAM$/);
  });
});

describe("cameraErrorMessage", () => {
  it("says what the worker can do about it", () => {
    expect(cameraErrorMessage(new DOMException("", "NotAllowedError"))).toContain("Allow the camera");
    expect(cameraErrorMessage(new DOMException("", "NotReadableError"))).toContain("Another app");
    expect(cameraErrorMessage(new Error("other"))).toBe("The camera couldn't start. Try again.");
  });
});
