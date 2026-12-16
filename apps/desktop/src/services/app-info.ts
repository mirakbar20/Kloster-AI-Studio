export type RuntimeKind = "desktop" | "browser";

export interface AppInfo {
  version: string;
  runtime: RuntimeKind;
  platform: string;
}

function detectPlatform(): string {
  if (typeof navigator === "undefined") {
    return "Unknown";
  }

  const userAgent = navigator.userAgent;

  if (/Windows/i.test(userAgent)) {
    return "Windows";
  }

  if (/Mac OS X|Macintosh/i.test(userAgent)) {
    return "macOS";
  }

  if (/Linux/i.test(userAgent)) {
    return "Linux";
  }

  return "Unknown";
}

export async function getAppInfo(): Promise<AppInfo> {
  const fallback: AppInfo = {
    version: __APP_VERSION__,
    runtime: "browser",
    platform: detectPlatform(),
  };

  try {
    const { getVersion } = await import("@tauri-apps/api/app");
    const version = await getVersion();

    return { ...fallback, version, runtime: "desktop" };
  } catch {
    return fallback;
  }
}
