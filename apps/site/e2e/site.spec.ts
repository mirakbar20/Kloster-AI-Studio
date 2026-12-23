import { expect, test } from "@playwright/test";
import { expectAccessible, expectNoOverflow, sizes } from "./check";
import { languages, notFoundPages, pagePaths } from "./paths";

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

test("before the first version, the site says so instead of offering a file", async ({ page }) => {
  for (const path of ["/", "/download/"]) {
    await page.goto(path);
    await expect(page.getByText("The first version is not out yet.").first()).toBeVisible();
    await expect(page.locator('a[href*="/releases/latest/download/"]')).toHaveCount(0);
  }
});

test("an unknown address leads back to the site in its language", async ({ page }) => {
  for (const { path, heading } of notFoundPages) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
});

test("pages set no cookies and load nothing from other servers", async ({ page, context }) => {
  const foreign: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "localhost") {
      foreign.push(request.url());
    }
  });

  for (const path of ["/", "/ru/guides/check-a-command/", "/uz/privacy/"]) {
    await page.goto(path, { waitUntil: "networkidle" });
  }

  expect(foreign).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});
