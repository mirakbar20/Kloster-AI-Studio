import { describe, expect, it } from "vitest";
import { detectVisitor } from "./visitor";

const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15";
const windows =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36";

describe("detectVisitor", () => {
  it.each([
    ["Windows", windows, 0, undefined, "windows"],
    ["Windows with a touch screen", windows, 10, "x86", "windows"],
    ["a Mac in Safari", mac, 0, undefined, "macos"],
    ["a Mac with an Apple chip in Chrome", mac, 0, "arm", "macos-arm64"],
    ["a Mac with an Intel chip in Chrome", mac, 0, "x86", "macos-x64"],
    ["a Mac in a browser that hides the chip", mac, 0, "", "macos"],
    ["an iPad", mac, 5, undefined, "phone"],
    [
      "an iPhone",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148",
      5,
      undefined,
      "phone",
    ],
    ["Android", "Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari/537.36", 5, "", "phone"],
    [
      "Linux",
      "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:140.0) Firefox/140.0",
      0,
      undefined,
      "linux",
    ],
    ["Linux on ARM", "Mozilla/5.0 (X11; Linux aarch64) Chrome/140", 0, "arm", "unknown"],
    ["ChromeOS", "Mozilla/5.0 (X11; CrOS x86_64 16000.0.0) Chrome/140", 0, "x86", "unknown"],
    ["a program without a system", "curl/8.5", 0, undefined, "unknown"],
  ])("recognises %s", (_, userAgent, touchPoints, architecture, expected) => {
    expect(detectVisitor({ userAgent, touchPoints, architecture })).toBe(expected);
  });
});
