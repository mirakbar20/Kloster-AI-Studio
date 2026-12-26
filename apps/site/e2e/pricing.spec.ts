import { expect, test } from "@playwright/test";
import { expectAccessible, expectNoOverflow, sizes } from "./check";
import { languages, publishedSite } from "./paths";

test.use({ baseURL: publishedSite });

for (const { name, width, height } of sizes) {
  for (const { id, folder } of languages) {
    test(`prices and refunds are readable on a ${name} in ${id}`, async ({ page }) => {
      await page.setViewportSize({ width, height });

      for (const path of ["/pricing/", "/refunds/", "/terms/"]) {
        await page.goto(`${folder}${path}`);
        await expect(page.locator("h1")).toBeVisible();
        await expectNoOverflow(page, path);
        await expectAccessible(page);
      }

      await page.goto(`${folder}/pricing/`);
      await expect(page.locator("main li h2")).toHaveCount(6);
      await expect(page.locator("main")).toContainText("$500");
      await page.locator(`main a[href="${folder}/refunds/"]`).click();
      await expect(page).toHaveURL(new RegExp(`${folder}/refunds/$`));
    });
  }
}
