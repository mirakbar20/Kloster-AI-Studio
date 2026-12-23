export type Visitor =
  "windows" | "macos" | "macos-arm64" | "macos-x64" | "linux" | "phone" | "unknown";

export interface BrowserSignals {
  userAgent: string;
  touchPoints: number;
  /** Only Chromium browsers tell it. Safari and Firefox name every Mac an Intel Mac. */
  architecture?: string;
}

/** Decides which download to offer. When in doubt, the page shows all of them. */
export function detectVisitor({ userAgent, touchPoints, architecture }: BrowserSignals): Visitor {
  if (/android|iphone|ipad|ipod|mobile/i.test(userAgent)) {
    return "phone";
  }

  if (/macintosh/i.test(userAgent)) {
    // An iPad introduces itself as a Mac, but no Mac has a touch screen.
    if (touchPoints > 1) {
      return "phone";
    }

    return architecture === "arm" ? "macos-arm64" : architecture === "x86" ? "macos-x64" : "macos";
  }

  if (/windows nt/i.test(userAgent)) {
    return "windows";
  }

  return /linux x86_64|linux amd64/i.test(userAgent) && !/cros/i.test(userAgent)
    ? "linux"
    : "unknown";
}
