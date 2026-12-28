/** Chrome's newer API. Safari and Firefox don't have it, so TypeScript doesn't list it. */
type UserAgentData = {
  getHighEntropyValues: (hints: string[]) => Promise<{ model?: string; platform?: string; platformVersion?: string }>;
};

/** Best guess from the user agent text, e.g. "Chrome on Linux", "iPhone" or "SM-G991B, Android 13". */
export function describeUserAgent(ua: string): string {
  if (/iPhone|iPad/.test(ua)) return /iPad/.test(ua) ? "iPad" : "iPhone";
  const android = /Android ([\d.]+); ([^;)]+)/.exec(ua);
  // Chrome hides the real model and version in this text and writes "Android 10; K" for every phone.
  if (android) return android[2] === "K" ? "Android phone" : `${android[2].trim()}, Android ${android[1]}`;
  const browser = ["Edg", "Firefox", "Chrome", "Safari"].find((name) => ua.includes(`${name}/`)) ?? "Browser";
  const system = ["Windows", "Mac OS", "CrOS", "Linux"].find((name) => ua.includes(name)) ?? "computer";
  return `${browser === "Edg" ? "Edge" : browser} on ${system === "Mac OS" ? "Mac" : system}`;
}

/** The phone a photo is taken with, e.g. "Pixel 7, Android 14". */
export async function getDeviceInfo(): Promise<string> {
  const data = (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData;
  try {
    const { model, platform, platformVersion } = (await data?.getHighEntropyValues(["model", "platformVersion"])) ?? {};
    if (model) return `${model}, ${platform} ${platformVersion?.split(".")[0] ?? ""}`.trim();
  } catch {
    // Some browsers refuse to share the model. The user agent text below still works.
  }
  return describeUserAgent(navigator.userAgent);
}
