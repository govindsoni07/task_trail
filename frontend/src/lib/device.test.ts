import { afterEach, describe, expect, it, vi } from "vitest";

import { describeUserAgent, getDeviceInfo } from "./device";

const PIXEL = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";

describe("describeUserAgent", () => {
  it.each([
    [PIXEL, "Android phone"],
    ["Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 Chrome/110.0 Mobile Safari/537.36", "SM-G991B, Android 13"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile Safari/604.1", "iPhone"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36 Edg/143.0", "Edge on Windows"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0", "Firefox on Linux"],
  ])("%s", (ua, expected) => {
    expect(describeUserAgent(ua)).toBe(expected);
  });
});

describe("getDeviceInfo", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the real model when the browser shares it", async () => {
    const getHighEntropyValues = async () => ({ model: "Pixel 7", platform: "Android", platformVersion: "14.0.0" });
    vi.stubGlobal("navigator", { userAgent: PIXEL, userAgentData: { getHighEntropyValues } });
    expect(await getDeviceInfo()).toBe("Pixel 7, Android 14");
  });

  it("falls back to the user agent when it doesn't", async () => {
    const getHighEntropyValues = () => Promise.reject(new Error("not allowed"));
    vi.stubGlobal("navigator", { userAgent: PIXEL, userAgentData: { getHighEntropyValues } });
    expect(await getDeviceInfo()).toBe("Android phone");
  });
});
