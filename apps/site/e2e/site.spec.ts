import { expect, test } from "@playwright/test";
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
  await page.getByRole("link", { name: "Русский" }).click();
  await expect(page).toHaveURL("/ru/guides/check-a-command/");
  await page.getByRole("link", { name: "Oʻzbekcha" }).click();
  await expect(page).toHaveURL("/uz/guides/check-a-command/");
  await expect(page.locator("html")).toHaveAttribute("lang", "uz");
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
  await expect(page.locator("header img")).toHaveAttribute("src", "/brand/winter/mark.svg");
  await expect(page.locator(".snowflake").first()).toBeAttached();
  await expect(page.locator(".snowflake")).toHaveCount(0, { timeout: 8_000 });
  await expectNoOverflow(page, "/ru/");
  await expectAccessible(page);

  await page.clock.setFixedTime(new Date(2027, 0, 15, 12));
  await page.reload();
  await expect(page.locator("header img")).toHaveAttribute("src", "/kloster-mark.svg");
  await expect(page.getByText("С Новым годом!")).toBeHidden();
  await expect(page.locator(".snowflake")).toHaveCount(0);
});

test("reduced motion keeps the lights and leaves out the snow", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date(2026, 11, 31, 12));
  await page.goto("/");
  await expect(page.getByText("Happy New Year!")).toBeVisible();
  await expect(page.locator(".snowflake")).toHaveCount(0);
});
