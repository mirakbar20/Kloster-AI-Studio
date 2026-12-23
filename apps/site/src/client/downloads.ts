import { detectVisitor } from "../visitor";

/** Not every browser has it, and TypeScript does not know it yet. */
interface UserAgentData {
  getHighEntropyValues(hints: string[]): Promise<{ architecture?: string }>;
}

async function architecture(): Promise<string | undefined> {
  const { userAgentData } = navigator as Navigator & { userAgentData?: UserAgentData };

  try {
    return (await userAgentData?.getHighEntropyValues(["architecture"]))?.architecture;
  } catch {
    return undefined;
  }
}

/** Shares the address of the site, so that it can be opened on a computer. */
async function sendLink(button: HTMLElement): Promise<void> {
  const url = new URL(button.dataset.sendLink ?? "/", location.origin).href;
  const status = button.closest("[data-visitor]")?.querySelector<HTMLElement>("[role=status]");
  const tell = (text: string) => {
    if (status) {
      status.textContent = text;
    }
  };

  if (navigator.share) {
    try {
      await navigator.share({ title: "Kloster AI Studio", url });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
    }
  }

  try {
    await navigator.clipboard.writeText(url);
    tell(button.dataset.copied ?? "");
  } catch {
    tell(`${button.dataset.byHand}${url}`);
  }
}

export async function setUpDownloads(): Promise<void> {
  const places = document.querySelectorAll<HTMLElement>("[data-download]");

  if (places.length === 0) {
    return;
  }

  const visitor = detectVisitor({
    userAgent: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    architecture: await architecture(),
  });

  for (const place of places) {
    for (const variant of place.querySelectorAll<HTMLElement>("[data-visitor]")) {
      variant.hidden = variant.dataset.visitor !== visitor;
    }

    for (const button of place.querySelectorAll<HTMLElement>("[data-send-link]")) {
      button.addEventListener("click", () => void sendLink(button));
    }
  }
}
