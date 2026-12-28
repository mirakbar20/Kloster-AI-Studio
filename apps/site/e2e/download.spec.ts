import { devices, expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, sizes } from "./check";
import { languages, publishedSite } from "./paths";

test.use({ baseURL: publishedSite });

const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15";
const systems = [
  {
    name: "Windows",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/140.0",
    button: "Download for Windows",
    file: "Kloster-AI-Studio-windows-x64-setup.exe",
  },
  {
    name: "a Mac that does not name its chip",
    userAgent: mac,
    button: "Download for a Mac with an Apple chip",
    file: "Kloster-AI-Studio-macos-arm64.dmg",
  },
  {
    name: "Linux",
    userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0",
    button: "Download for Ubuntu and Debian",
    file: "Kloster-AI-Studio-linux-x64.deb",
  },
];

/** Firefox and Safari do not have this interface, and Chromium would name the test computer. */
const hideChip = (page: Page) =>
  page.addInitScript(() => Object.defineProperty(navigator, "userAgentData", { value: undefined }));

for (const { name, userAgent, button, file } of systems) {
  test.describe(name, () => {
    test.use({ userAgent });

    test("gets its file with one press on the first screen", async ({ page }) => {
      await hideChip(page);
      await page.goto("/");
      const link = page.getByRole("link", { name: button });
      await expect(link).toBeInViewport();
      await expect(link).toHaveAttribute("href", new RegExp(`/releases/latest/download/${file}$`));
      await expect(page.locator("[data-visitor]:visible")).toHaveCount(1);
    });
  });
}

test.describe("a Mac that names its chip", () => {
  test.use({ userAgent: mac });

  test("gets the file for that chip", async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "userAgentData", {
        value: { getHighEntropyValues: () => Promise.resolve({ architecture: "x86" }) },
      }),
    );
    await page.goto("/uz/download/");
    const button = page.getByRole("link", { name: "Intel chipli Mac uchun yuklab olish" });
    await expect(button).toHaveAttribute("href", /macos-x64\.dmg$/);
    await expect(page.getByRole("link", { name: "Menda Apple chipli Mac" })).toBeVisible();
  });
});

test.describe("a phone", () => {
  const { userAgent, viewport, hasTouch, isMobile } = devices["Pixel 7"];
  test.use({ userAgent, viewport, hasTouch, isMobile });

  test("gets a link to open on a computer instead of a file", async ({ page }) => {
    await page.addInitScript(() => {
      const shared: unknown[] = [];
      Object.assign(window, { shared });
      Object.defineProperty(navigator, "share", {
        value: (data: unknown) => Promise.resolve(void shared.push(data)),
      });
    });
    await page.goto("/ru/");
    await expect(page.getByText("ИИ работает в вашем проекте")).toBeVisible();
    // The landscape is in the first screen: the text leaves a third of it free.
    const text = await page.locator("[data-above-sky]").boundingBox();
    expect(text!.y + text!.height).toBeLessThan(page.viewportSize()!.height * 0.67);
    await expect(page.locator('a[href*="/releases/latest/download/"]:visible')).toHaveCount(0);
    await page.getByRole("button", { name: "Отправить себе ссылку" }).click();
    expect(await page.evaluate(() => (window as unknown as { shared: unknown }).shared)).toEqual([
      { title: "Kloster AI Studio", url: `${publishedSite}/ru/` },
    ]);
  });

  test("copies the link when the browser cannot share", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
    await page.goto("/download/");
    await page.getByRole("button", { name: "Send myself the link" }).click();
    await expect(page.getByRole("status")).toContainText("The link is copied.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${publishedSite}/`);
  });

  test("shows the address when it cannot copy either", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "clipboard", { value: undefined });
    });
    await page.goto("/uz/");
    await page.getByRole("button", { name: "Havolani oʻzimga yuborish" }).click();
    await expect(page.getByRole("status").first()).toContainText(`${publishedSite}/uz/`);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the button leads to all versions", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("main").getByRole("link", { name: "Download", exact: true }).click();
    await expect(page).toHaveURL(`${publishedSite}/download/`);
    await expect(page.getByRole("link", { name: "Installer (.exe)" })).toBeVisible();
  });
});

for (const { id, folder } of languages) {
  for (const { name, width, height } of sizes) {
    test(`the published pages in ${id} fit and are accessible on ${name}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height });

      for (const path of ["/", "/download/", "/privacy/", "/terms/"]) {
        await page.goto(`${folder}${path}`);
        // Every variant of the button, not only the one for the test computer.
        await page.evaluate(() =>
          document
            .querySelectorAll<HTMLElement>("[data-visitor]")
            .forEach((variant) => (variant.hidden = false)),
        );
        await expectNoOverflow(page, path);
        await expectAccessible(page);
      }
    });
  }
}
