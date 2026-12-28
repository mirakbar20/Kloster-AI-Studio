import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, sizes } from "./check";
import { languages, notFoundPages, pagePaths } from "./paths";

/** The tests must not ask Google for ads: requests from a test are not visits. */
const AD_SCRIPT = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js";
test.beforeEach(({ context }) =>
  context.route(
    ({ hostname }) => hostname !== "localhost",
    (route) => route.abort(),
  ),
);

for (const { id, folder } of languages) {
  for (const { name, width, height } of sizes) {
    test(`every page in ${id} fits and is accessible on ${name}`, async ({ page }) => {
      test.slow();
      // With motion, the parts further down are hidden until the reader reaches them.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height });

      for (const path of pagePaths.map((path) => `${folder}${path}`)) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(200);
        await expectNoOverflow(page, path);
        await expectAccessible(page);
      }
    });
  }
}

test("the example changes the file only after both steps", async ({ page }) => {
  await page.goto("/");
  const disk = page.getByRole("region", { name: "The file on disk" });
  const change = page.getByRole("region", { name: "Proposed change" });
  const added = disk.getByText("if (!isEmail(form.email)) {");

  await expect(disk.getByRole("status")).toContainText("Not changed");
  await change.getByRole("button", { name: "Approve change" }).dblclick();
  await expect(disk.getByRole("status")).toContainText("Still not changed");
  await expect(added).toBeHidden();

  await change.getByRole("button", { name: "Write to file" }).click();
  await expect(added).toBeVisible();
  await expect(change.getByRole("button", { name: "Start again" })).toBeFocused();
  await expectAccessible(page);

  await page.keyboard.press("Enter");
  await expect(added).toBeHidden();
  await change.getByRole("button", { name: "Reject" }).click();
  await expect(disk.getByRole("status")).toContainText("The proposal is closed");
  await expect(added).toBeHidden();
});

test("the example speaks the language of the page", async ({ page }) => {
  await page.goto("/uz/");
  await page.getByRole("button", { name: "Oʻzgarishni tasdiqlash" }).click();
  await expect(page.getByRole("status")).toContainText("Hali ham oʻzgarmagan");
  await page.getByRole("button", { name: "Faylga yozish" }).click();
  await expect(page.getByRole("status")).toContainText("Oʻzgardi");
});

test("the language links lead to the same page", async ({ page }) => {
  await page.goto("/guides/check-a-command/");
  const languageMenu = page.locator("[data-languages]");

  for (const [name, language] of [
    ["Русский", "ru"],
    ["Oʻzbekcha", "uz"],
    ["Español", "es"],
    ["Türkçe", "tr"],
    ["简体中文", "zh"],
    ["Deutsch", "de"],
    ["Français", "fr"],
    ["Português (Brasil)", "pt"],
    ["日本語", "ja"],
    ["한국어", "ko"],
  ]) {
    await languageMenu.locator("summary").click();
    await languageMenu.getByRole("link", { name }).click();
    await expect(page).toHaveURL(`/${language}/guides/check-a-command/`);
    await expect(page.locator("html")).toHaveAttribute("lang", language);
  }
});

test("the language menu works with the keyboard and closes by itself", async ({ page }) => {
  await page.goto("/");
  const summary = page.locator("[data-languages] summary");
  const spanish = page.locator("[data-languages]").getByRole("link", { name: "Español" });

  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(spanish).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(spanish).toBeHidden();
  await expect(summary).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(spanish).toBeVisible();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(spanish).toBeHidden();
});

test("the site offers the files of the published version", async ({ page }) => {
  for (const path of ["/", "/download/"]) {
    await page.goto(path);
    await expect(page.getByText("The first version is not out yet.")).toHaveCount(0);
    await expect(page.locator('a[href*="/releases/latest/download/"]').first()).toBeAttached();
  }
});

test("an unknown address leads back to the site in its language", async ({ page }) => {
  for (const { path, heading } of notFoundPages) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
});

test("pages set no cookies and load only the ad script, and only on a guide", async ({
  page,
  context,
}) => {
  const foreign: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "localhost") {
      foreign.push(request.url());
    }
  });

  for (const path of ["/", "/ru/", "/download/", "/privacy/", "/uz/guides/check-a-command/"]) {
    await page.goto(path, { waitUntil: "networkidle" });
  }
  expect(foreign).toEqual([]);

  await page.goto("/ru/guides/check-a-command/", { waitUntil: "networkidle" });
  expect(foreign.map((address) => address.split("?")[0])).toEqual([AD_SCRIPT]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test("the New Year look comes and goes with the season", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date(2026, 11, 31, 12));
  await page.goto("/ru/");
  await expect(page.getByText("С Новым годом!")).toBeVisible();
  await expect(page.locator("header img")).toHaveAttribute("src", "/brand/winter/mark-base.svg");
  await expect(page.locator(".snowflake").first()).toBeAttached();
  await expect(page.locator(".snowflake")).toHaveCount(0, { timeout: 8_000 });
  await expectNoOverflow(page, "/ru/");
  await expectAccessible(page);

  await page.clock.setFixedTime(new Date(2027, 0, 15, 12));
  await page.reload();
  await expect(page.locator("header img")).toHaveAttribute("src", "/brand/mark-base.svg");
  await expect(page.getByText("С Новым годом!")).toBeHidden();
  await expect(page.locator(".snowflake")).toHaveCount(0);
});

test("reduced motion keeps the lights and leaves out the snow", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date(2026, 11, 31, 12));
  await page.goto("/");
  await expect(page.getByText("Happy New Year!")).toBeVisible();
  await expect(page.locator("[data-motion]").first()).toBeHidden();
  await expect(page.locator(".snowflake")).toHaveCount(0);
});

test("the terminal answers in the language of the page and turns the day", async ({ page }) => {
  await page.goto("/ru/");
  const terminal = page.locator("[data-terminal]");
  const input = terminal.getByRole("textbox", { name: "Команда" });

  await input.fill("KEYS");
  await input.press("Enter");
  await expect(terminal.locator("[data-log]")).toContainText("Ключ хранит сама система");
  await expect(input).toHaveValue("");
  await terminal.getByRole("button", { name: "sunset" }).click();
  await expect(terminal.locator("[data-log]")).toContainText("Закат");
  await input.fill("rm -rf /");
  await input.press("Enter");
  await expect(terminal.locator("[data-log]")).toContainText("Нет такой команды");
  await input.fill("clear");
  await input.press("Enter");
  await expect(terminal.locator("[data-log]")).toBeEmpty();
});

test("the motion of the start page can be stopped", async ({ page }) => {
  await page.goto("/");
  const running = () =>
    page.locator(".tape").evaluate((tape) => getComputedStyle(tape).animationPlayState);
  expect(await running()).toBe("running");
  await page.getByRole("button", { name: "Stop the motion" }).first().click();
  expect(await running()).toBe("paused");
  await expect(page.getByRole("button", { name: "Start the motion" })).toHaveCount(2);
  await page.getByRole("button", { name: "Start the motion" }).first().click();
  expect(await running()).toBe("running");
});

test("without scripts the start page says everything and offers no dead controls", async ({
  browser,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Your code\.\s+Your rules\./);
  await expect(page.locator("[data-terminal] form")).toBeHidden();
  await expect(page.locator("[data-motion]").first()).toBeHidden();
  await expect(page.locator("[data-terminal]").getByText("in your folder")).toBeVisible();
  await page.close();
});

const hiddenParts = (page: Page) =>
  page
    .locator("[data-reveal]")
    .evaluateAll((parts) => parts.filter((part) => getComputedStyle(part).opacity === "0").length);

for (const { name, width, height } of sizes) {
  test(`every part of the start page appears on the way down on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect.poll(() => hiddenParts(page)).toBeGreaterThan(10);

    const end = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let top = 0; top < end; top += height / 2) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), top);
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => setTimeout(done))),
      );
    }
    await expect.poll(() => hiddenParts(page)).toBe(0);
    await expectNoOverflow(page, "/");
  });
}

test("a jump to the end leaves nothing hidden above", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => hiddenParts(page)).toBeGreaterThan(10);
  await page.evaluate(() =>
    scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
  );
  await expect.poll(() => hiddenParts(page)).toBe(0);
});

test("reduced motion hides no part of the page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await hiddenParts(page)).toBe(0);
});
