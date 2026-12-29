import { describe, expect, it, vi } from "vitest";

// The real client needs Supabase keys, which CI doesn't have. This helper doesn't use it.
vi.mock("./api", () => ({ api: {} }));

import { toProofForm } from "./proofs";

describe("toProofForm", () => {
  it("numbers each photo's fields the way the API reads them", () => {
    const photo = {
      blob: new Blob(["jpeg"], { type: "image/jpeg" }),
      url: "blob:1",
      lat: 18.5204,
      lng: 73.8567,
      accuracy: 6,
      capturedAt: new Date("2026-12-24T06:12:08Z"),
      device: "Pixel 7, Android 14",
    };
    const form = toProofForm({ clientUuid: "abc", remarks: " No leaks. ", photos: [photo, { ...photo, lat: 19 }] });

    expect(form.get("client_uuid")).toBe("abc");
    expect(form.get("remarks")).toBe("No leaks.");
    expect(form.get("photos[0]captured_at")).toBe("2026-12-24T06:12:08.000Z");
    expect(form.get("photos[0]gps_accuracy_m")).toBe("6");
    expect(form.get("photos[1]gps_lat")).toBe("19");
    expect((form.get("photos[1]image") as File).type).toBe("image/jpeg");
    expect(form.has("photos[0]url")).toBe(false);
  });
});
