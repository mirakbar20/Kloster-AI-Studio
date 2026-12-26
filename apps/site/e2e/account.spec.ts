import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, sizes } from "./check";
import { languages, publishedSite } from "./paths";

test.use({ baseURL: publishedSite });

const EMAIL = "a.long.address.for.this.test@example.com";
const PAYMENT_PAGE = "https://test.checkout.dodopayments.com/session/cks_1";

/** Stands in for the server. The real one has its own tests for cookies and origins. */
async function serve(page: Page, signedIn: boolean) {
  const state = {
    signedIn,
    paid: 0,
    subscription: null as object | null,
    asked: [] as { path: string; body: unknown }[],
  };
  const refuse = (status: number, name: string) => ({ status, json: { error: { name } } });
  const answers: Record<string, () => { status: number; json?: unknown }> = {
    "POST /sign-in/code": () => ({ status: 204 }),
    "POST /sign-in": () => {
      const { code } = state.asked.at(-1)!.body as { code: string };
      if (code !== "123456") {
        return refuse(400, "code_wrong");
      }
      state.signedIn = true;
      return { status: 204 };
    },
    "POST /sign-out": () => {
      state.signedIn = false;
      return { status: 204 };
    },
    "GET /plans": () => ({
      status: 200,
      json: {
        plans: [
          { id: "free", name: "Free", price: 0, credits: 0 },
          { id: "start", name: "Start", price: 5_000_000, credits: 3_000_000 },
          { id: "ultra", name: "Ultra", price: 500_000_000, credits: 350_000_000 },
        ],
        pack: { price: 13_000_000, credits: 10_000 },
      },
    }),
    "GET /account": () =>
      state.signedIn
        ? {
            status: 200,
            json: {
              email: EMAIL,
              plan: state.subscription ? "start" : "free",
              plan_until: null,
              credits: { free: 230_000, paid: state.paid + 300_000, pack: 300_000 },
              payments: true,
              subscription: state.subscription,
              month: [
                { model: "anthropic/claude-with-a-long-name", requests: 1204, cost: 1_340_000 },
                { model: "deepseek/deepseek-v4.1-flash", requests: 3, cost: 9_100 },
              ],
            },
          }
        : refuse(401, "signed_out"),
    "DELETE /account": () => {
      state.signedIn = false;
      return { status: 204 };
    },
    "POST /checkout": () => ({ status: 200, json: { url: PAYMENT_PAGE } }),
  };

  await page.route("http://localhost:8787/v1/web/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/v1/web", "");
    state.asked.push({ path, body: request.postDataJSON() });
    const { status, json } = answers[`${request.method()} ${path}`]();
    await route.fulfill({
      status,
      contentType: "application/json",
      body: json ? JSON.stringify(json) : "",
      headers: {
        "Access-Control-Allow-Origin": publishedSite,
        "Access-Control-Allow-Credentials": "true",
      },
    });
  });
  await page.route("https://test.checkout.dodopayments.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Payment</title>" }),
  );
  return state;
}

for (const { name, width, height } of sizes) {
  test(`a person signs in, buys, and deletes the account on ${name}`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      // The browser itself reports the refusals that this test asks for.
      if (message.type() === "error" && !/status of 40[01]/.test(message.text())) {
        problems.push(message.text());
      }
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    const server = await serve(page, false);
    await page.goto("/ru/");
    await page.getByRole("link", { name: "Аккаунт" }).first().click();
    await expect(page).toHaveURL("/ru/account/");

    await page.getByLabel("Почта").fill(EMAIL);
    await expectAccessible(page);
    await page.getByRole("button", { name: "Получить код" }).click();
    await expect(page.getByText(/^Мы отправили код на/)).toBeVisible();
    expect(server.asked.at(-1)?.body).toEqual({ email: EMAIL, language: "ru" });
    await page.getByLabel("Код из письма").fill("000000");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toHaveText("Код неверный или устарел.");
    await expectAccessible(page);
    await page.getByLabel("Код из письма").fill("123456");
    await page.keyboard.press("Enter");

    await expect(page.getByText(EMAIL, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("row", { name: /claude-with-a-long-name.*1.?204.*1,34/ }),
    ).toBeVisible();
    await expectNoOverflow(page, "/ru/account/");
    await expectAccessible(page);
    if (process.env.UI_PICTURES) {
      await page.screenshot({
        path: `${process.env.UI_PICTURES}/site-account-${width}.png`,
        fullPage: true,
      });
    }

    await page.getByRole("button", { name: "Купить: Start" }).click();
    await expect(page).toHaveURL(PAYMENT_PAGE);
    expect(server.asked.at(-1)?.body).toEqual({ item: "start", language: "ru" });

    await page.goto(`/ru/account/?subscription_id=sub_1&status=active&email=${EMAIL}`);
    await expect(page.getByText(/^Платёж получен/)).toBeVisible();
    await expect(page).toHaveURL("/ru/account/");
    server.paid = 3_000_000;
    server.subscription = {
      plan: "start",
      status: "active",
      ends: false,
      next_payment: "2027-01-26T10:00:00Z",
    };
    await expect(page.getByText(/^Тариф Start\. Следующий платёж: 26 января 2027/)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText("3,00 $", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Купить: / })).toHaveCount(1);
    await expect(page.getByText(/^Сначала завершите тариф/)).toBeVisible();

    server.subscription = { ...server.subscription, ends: true };
    await page.reload();
    const remove = page.getByRole("button", { name: "Удалить навсегда" });
    await expect(remove).toBeDisabled();
    await page.getByLabel(/^Для подтверждения/).fill(EMAIL.toUpperCase());
    await remove.click();
    await expect(page.getByText("Аккаунт Kloster удалён.")).toBeVisible();
    await expect(page.getByLabel("Почта")).toBeVisible();
    await expect(page.getByText(EMAIL)).toHaveCount(0);
    expect(problems).toEqual([]);
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  });
}

for (const { id, folder } of languages) {
  test(`the account page in ${id} fits a phone and signs out`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    const server = await serve(page, true);
    await page.goto(`${folder}/account/`);
    await expect(page.getByRole("table")).toBeVisible();
    await expectNoOverflow(page, id);
    await expectAccessible(page);
    await page.getByRole("button", { name: /^(Sign out|Выйти|Chiqish)$/ }).click();
    await expect(page.getByRole("textbox")).toBeVisible();
    expect(server.asked.at(-1)?.path).toBe("/sign-out");
  });
}

test("a server that is away is named, and a second try works", async ({ page }) => {
  await page.route("http://localhost:8787/**", (route) => route.abort());
  await page.goto("/account/");
  await expect(page.getByRole("alert")).toContainText("does not answer");
  await page.unroute("http://localhost:8787/**");
  await serve(page, true);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(EMAIL, { exact: true })).toBeVisible();
});

test("the account page opens no foreign payment page", async ({ page }) => {
  await serve(page, true);
  await page.route("**/v1/web/checkout", (route) =>
    route.fulfill({
      json: { url: "https://dodopayments.com.bad.example/" },
      headers: {
        "Access-Control-Allow-Origin": publishedSite,
        "Access-Control-Allow-Credentials": "true",
      },
    }),
  );
  await page.goto("/account/");
  await page.getByRole("button", { name: "Buy: Start" }).click();
  await expect(page.getByRole("alert")).toContainText("could not be opened");
  await expect(page).toHaveURL("/account/");
});
