import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { notFoundPaths, pagePaths } from "./paths";

const sizes = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
];

async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target)}`)).toEqual(
    [],
  );
}

for (const { name, width, height } of sizes) {
  test(`every page fits and is accessible on ${name}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });

    for (const path of pagePaths) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, path).toBe(0);
      await expectAccessible(page);
    }
  });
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

test("an unknown address leads back to the site", async ({ page }) => {
  for (const path of notFoundPaths) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "This page does not exist" }),
    ).toBeVisible();
  }
});

test("pages set no cookies and load nothing from other servers", async ({ page, context }) => {
  const foreign: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "localhost") {
      foreign.push(request.url());
    }
  });

  for (const path of ["/", "/guides/check-a-command/", "/privacy/"]) {
    await page.goto(path, { waitUntil: "networkidle" });
  }

  expect(foreign).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});
