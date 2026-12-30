import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, sizes } from "./check";
import { languages, publishedSite } from "./paths";

test.use({ baseURL: publishedSite });

const EMAIL = "a.long.address.for.this.test@example.com";
const PAYMENT_PAGE = "https://test.checkout.dodopayments.com/session/cks_1";

const PICTURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const LONG_MODEL = "anthropic/claude-with-a-long-name";

const device = (name: string, kind: string, system: string, browser: string, current: boolean) => ({
  name,
  kind,
  system,
  browser,
  current,
  created_at: "2026-12-01T10:00:00Z",
  last_day: "2026-12-27",
});
const payment = (day: string, item: string, amount: number, status: string) => ({
  created_at: `${day}T10:00:00Z`,
  item,
  amount,
  currency: "USD",
  status,
});
const grant = (
  kind: string,
  plan: string | null,
  amount: number,
  left: number,
  expires_at: string | null,
  ended: boolean,
) => ({ created_at: "2026-11-26T10:00:00Z", kind, plan, amount, left, expires_at, ended });

/** Stands in for the server. The real one has its own tests for cookies and origins. */
async function serve(page: Page, signedIn: boolean) {
  const state = {
    signedIn,
    paid: 0,
    subscription: null as object | null,
    asked: [] as { path: string; body: unknown }[],
    query: new URLSearchParams(),
    limit: { month: 1_000_000 as number | null, spent: 210_000, mail: true },
    ways: [] as string[],
    email: true,
    models: true,
    profile: {
      name: "Alexandra Constantinopolitanskaya",
      picture: PICTURE as string | null,
      since: "2026-12-01T10:00:00Z",
      ways: ["google"],
    },
    devices: [
      device("this", "web", "windows", "edge", true),
      device("laptop", "app", "macos", "", false),
      device("phone", "web", "", "", false),
    ],
  };
  const refuse = (status: number, name: string) => ({ status, json: { error: { name } } });
  const answers: Record<string, () => { status: number; json?: unknown }> = {
    "GET /sign-in/ways": () => ({ status: 200, json: { ways: state.ways, email: state.email } }),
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
        pack: { price: 17_000_000, credits: 10_000 },
      },
    }),
    "GET /account": () =>
      state.signedIn
        ? {
            status: 200,
            json: {
              email: EMAIL,
              models: state.models,
              plan: state.subscription ? "start" : "free",
              plan_until: null,
              credits: state.models
                ? { free: 230_000, paid: state.paid + 300_000, pack: 300_000 }
                : { free: 0, paid: 0, pack: 0 },
              payments: state.models,
              limit: state.limit,
              subscription: state.subscription,
              month: [],
            },
          }
        : refuse(401, "signed_out"),
    "POST /settings": () => {
      const wanted = state.asked.at(-1)!.body as { month_limit: number | null; mail: boolean };
      state.limit = { ...state.limit, month: wanted.month_limit, mail: wanted.mail };
      return { status: 204 };
    },
    "GET /usage": () => {
      const days = Number(state.query.get("days"));
      const row = (back: number, model: string, requests: number, cost: number) => ({
        day: new Date(Date.UTC(2026, 11, 28 - back)).toISOString().slice(0, 10),
        model,
        requests,
        cost,
      });
      return {
        status: 200,
        json: {
          today: "2026-12-28",
          days,
          rows: [
            ...(days > 7 ? [row(20, LONG_MODEL, 1_100, 1_200_000)] : []),
            row(3, LONG_MODEL, 104, 140_000),
            row(0, LONG_MODEL, 20, 60_500),
            row(0, "deepseek/deepseek-v4.1-flash", 3, 9_100),
          ],
        },
      };
    },
    "GET /requests": () => {
      const older = state.query.has("before");
      return {
        status: 200,
        json: {
          more: !older,
          rows: Array.from({ length: older ? 2 : 4 }, (_, index) => ({
            created_at: `2026-12-${older ? 20 : 27}T10:00:0${9 - index}.123456Z`,
            model: index ? "deepseek/deepseek-v4.1-flash" : LONG_MODEL,
            counting: !older && index === 0,
            cost: index * 1_200,
            input_tokens: index ? 41_000 : null,
            output_tokens: index ? 900 : null,
          })),
        },
      };
    },
    "GET /money": () => ({
      status: 200,
      json: {
        payments: [
          payment("2026-12-20", "pack", 1_904, "refunded"),
          payment("2026-11-26", "start", 560, "paid"),
        ],
        credits: [
          grant("pack", null, 10_000_000, 300_000, null, false),
          grant("plan", "start", 3_000_000, 1_000, "2027-01-26T10:00:00Z", false),
          grant("owner", null, 1_000_000, 0, null, false),
          grant("gift", null, 200_000, 90_000, "2026-12-01T10:00:00Z", true),
        ],
      },
    }),
    "GET /profile": () => ({ status: 200, json: state.profile }),
    "POST /profile": () => {
      state.profile.name = (state.asked.at(-1)!.body as { name: string }).name;
      return { status: 204 };
    },
    "DELETE /profile/picture": () => {
      state.profile.picture = null;
      return { status: 204 };
    },
    "POST /ways/github": () => ({ status: 200, json: { url: `${publishedSite}/connect` } }),
    "DELETE /ways/google": () => {
      if (state.profile.ways.length === 1 && !state.email) {
        return refuse(409, "last_way");
      }
      state.profile.ways = state.profile.ways.filter((way) => way !== "google");
      return { status: 204 };
    },
    "GET /data": () => ({ status: 200, json: { account: { email: EMAIL } } }),
    "GET /devices": () => ({ status: 200, json: { devices: state.devices } }),
    "DELETE /devices": () => {
      state.devices = state.devices.filter(({ current }) => current);
      return { status: 204 };
    },
    "DELETE /account": () => {
      state.signedIn = false;
      return { status: 204 };
    },
    "POST /checkout": () => ({ status: 200, json: { url: PAYMENT_PAGE } }),
  };

  await page.route("http://localhost:8787/v1/web/**", async (route) => {
    const request = route.request();
    const address = new URL(request.url());
    const path = address.pathname.replace("/v1/web", "");
    state.query = address.searchParams;
    state.asked.push({ path, body: request.postDataJSON() });
    const named = /^\/devices\/(.+)$/.exec(path);
    if (named) {
      state.devices = state.devices.filter(({ name }) => name !== named[1]);
    }
    const { status, json } = named
      ? { status: 204, json: undefined }
      : answers[`${request.method()} ${path}`]();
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
    await expect(page.getByText(/^За 7 дней: 210 кредитов, 127 запросов\.$/)).toBeVisible();
    await expectNoOverflow(page, "/ru/account/");
    await expectAccessible(page);
    if (process.env.UI_PICTURES) {
      await page.screenshot({
        path: `${process.env.UI_PICTURES}/site-account-${width}.png`,
        fullPage: true,
      });
    }

    await page.getByRole("link", { name: "Тариф и кредиты" }).click();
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
    await expect(page.getByText(/^Тариф Start\. Следующий платёж: 26 января 2027\./)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(/^3.?000$/)).toBeVisible();
    await page.getByRole("link", { name: "Тариф и кредиты" }).click();
    await expect(page.getByRole("button", { name: /^Купить: / })).toHaveCount(1);
    await page.getByRole("link", { name: "Настройки" }).click();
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

for (const { name, width, height } of sizes) {
  test(`a person signs in with Google or GitHub on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const server = await serve(page, false);
    // A name that this page does not know gets no button.
    server.ways = ["github", "google", "other"];
    let place = "/uz/account/?sign_in=cancelled";
    const started: string[] = [];
    await page.route("http://localhost:8787/v1/sign-in/with/**", (route) => {
      started.push(route.request().url());
      return route.fulfill({ status: 303, headers: { Location: `${publishedSite}${place}` } });
    });
    await page.goto("/uz/account/");
    const google = page.getByRole("link", { name: "Google bilan kirish" });
    const github = page.getByRole("link", { name: "GitHub bilan kirish" });
    await expect(google).toBeVisible();
    await expect(github).toBeVisible();
    await expect(page.getByLabel("Pochta")).toBeVisible();
    await expectAccessible(page);
    await expectNoOverflow(page, "/uz/account/");
    if (process.env.UI_PICTURES) {
      await page.screenshot({ path: `${process.env.UI_PICTURES}/site-sign-in-${width}.png` });
    }

    await google.click();
    await expect(page.getByRole("alert")).toHaveText(/^Kirish tugallanmadi/);
    await expect(page).toHaveURL("/uz/account/");
    await expectAccessible(page);

    place = "/uz/account/";
    server.signedIn = true;
    await github.click();
    await expect(page.getByText(EMAIL, { exact: true })).toBeVisible();
    expect(started).toEqual([
      "http://localhost:8787/v1/sign-in/with/google?language=uz",
      "http://localhost:8787/v1/sign-in/with/github?language=uz",
    ]);
  });
}

for (const { name, width, height } of sizes) {
  test(`a server with accounts only shows no money on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const server = await serve(page, false);
    Object.assign(server, { ways: ["google", "github"], email: false, models: false });
    await page.goto("/account/?sign_in=failed");
    await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveText(/choose another way\.$/);
    await expect(page.getByRole("link", { name: "Privacy policy" }).first()).toBeVisible();
    await expectAccessible(page);

    server.signedIn = true;
    // The address of a part that this account does not have still shows the account.
    await page.goto("/account/#credits");
    await page.reload();
    await expect(page.getByText("Alexandra Constantinopolitanskaya")).toBeVisible();
    await expect(page.locator("[data-account]").getByText(/plan|balance/i)).toHaveCount(0);
    await expectNoOverflow(page, "/account/");
    await expectAccessible(page);
    if (process.env.UI_PICTURES) {
      await page.screenshot({
        path: `${process.env.UI_PICTURES}/site-profile-${width}.png`,
        fullPage: true,
      });
    }
    await page.getByRole("link", { name: "Devices" }).click();
    await expect(page.getByText("Edge, Windows")).toBeVisible();
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByText("A question about your account?")).toBeVisible();
    await expect(page.locator("[data-account]").getByText(/credits|plan|balance/i)).toHaveCount(0);
    await expectNoOverflow(page, "/account/");
    await expectAccessible(page);
    if (process.env.UI_PICTURES) {
      await page.screenshot({
        path: `${process.env.UI_PICTURES}/site-accounts-only-${width}.png`,
        fullPage: true,
      });
    }

    await page.getByLabel(/^To confirm|^Type/).fill(EMAIL);
    await page.getByRole("button", { name: "Delete for good" }).click();
    await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible();
    expect(server.asked.map(({ path }) => path)).not.toContain("/plans");
  });
}

test("a code from an email works when the server does not tell the other ways", async ({
  page,
}) => {
  await serve(page, false);
  await page.route("http://localhost:8787/v1/web/sign-in/ways", (route) => route.abort());
  await page.goto("/account/?sign_in=<b>bad</b>");
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Continue with/ })).toHaveCount(0);
});

/** What is there only when the part has come from the server. */
const SIGNS: Record<string, RegExp> = {
  overview: /210/,
  usage: /41.?900/,
  credits: /10.?000/,
  payments: /19[.,]04/,
  profile: /Alexandra/,
  devices: /macOS/,
  settings: /./,
};

test("a person looks at the use of a time and takes it along", async ({ page }) => {
  await serve(page, true);
  await page.goto("/account/#usage");
  await expect(page.getByText("In 30 days: 1,410 credits, 1,227 requests.")).toBeVisible();
  await expect(page.getByRole("row", { name: /long-name 1,224 1,401/ })).toBeVisible();
  await page.locator('[data-day="2026-12-25"]').hover();
  await expect(page.getByText("25 December: 140 credits, 104 requests.")).toBeVisible();
  // The line of 1,000 credits crosses the column of 1,200, so the scale and the columns agree.
  const line = (await page.getByText("1,000", { exact: true }).locator("..").boundingBox())!;
  const column = (await page.locator('[data-day="2026-12-08"] > div').boundingBox())!;
  const floor = column.y + column.height;
  expect((floor - line.y) / column.height).toBeCloseTo(1_000 / 1_200, 1);
  await page.getByText("Show the days as a table").click();
  await expect(page.getByRole("row", { name: "28 December 23 70" })).toBeVisible();

  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save as a table (CSV)" }).click();
  const file = await waiting;
  expect(file.suggestedFilename()).toBe("kloster-2026-12-28.csv");
  expect(await readFile(await file.path(), "utf8")).toContain(`2026-12-28,"${LONG_MODEL}",20,60.5`);

  await page.getByRole("button", { name: "7 days" }).click();
  await expect(page.getByText("In 7 days: 210 credits, 127 requests.")).toBeVisible();
  const list = page.getByRole("table", { name: "Requests" });
  await expect(list.getByRole("row")).toHaveCount(5);
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(list.getByRole("row")).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Show more" })).toHaveCount(0);
});

test("a person sets a limit for the month", async ({ page }) => {
  const server = await serve(page, true);
  await page.goto("/account/");
  await expect(page.getByText("Limit for this month: 210 of 1,000 credits spent.")).toBeVisible();
  await page.getByRole("link", { name: "Change the limit" }).click();
  const limit = page.getByLabel("Most credits in a month");
  await expect(limit).toHaveValue("1,000");

  await limit.fill("a lot");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Write a whole number, for example 1000.")).toBeVisible();
  await expectAccessible(page);
  await limit.fill("200");
  await page.getByLabel(/^Email me when/).uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  expect(server.asked.filter(({ path }) => path === "/settings").at(-1)!.body).toEqual({
    month_limit: 200_000,
    mail: false,
    language: "en",
  });
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(
    page.getByText(/^Your limit of 200 credits is reached\. Paid credits work again on 1 /),
  ).toBeVisible();

  await page.getByRole("link", { name: "Change the limit" }).click();
  await limit.fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("link", { name: "Change the limit" })).toHaveCount(0);
});

test("a person changes the profile, connects GitHub, and takes a copy", async ({ page }) => {
  const server = await serve(page, true);
  Object.assign(server, { ways: ["google", "github"], email: false });
  await page.goto("/account/#profile");
  await expect(page.getByText("With us since 1 December 2026")).toBeVisible();
  const picture = page.locator("[data-account] img");
  await expect(picture).toHaveAttribute("src", PICTURE);

  await page.getByRole("button", { name: "Change" }).click();
  const name = page.getByLabel("Name", { exact: true });
  await expect(name).toBeFocused();
  await name.fill("Alex");
  await expectAccessible(page);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Alex", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change" })).toBeFocused();
  await page.getByRole("button", { name: "Change" }).click();
  await page.getByRole("button", { name: "Remove the picture" }).click();
  await expect(page.getByText("The picture is removed.")).toBeVisible();
  await expect(picture).toHaveAttribute("src", "/kloster-mark.svg");

  await page.getByRole("button", { name: "Disconnect Google" }).click();
  await expect(page.getByRole("alert")).toContainText("the only way");
  await page.route("**/connect", (route) => {
    server.profile.ways.push("github");
    return route.fulfill({
      status: 303,
      headers: { Location: `${publishedSite}/account/?sign_in=taken#profile` },
    });
  });
  await page.getByRole("button", { name: "Connect GitHub" }).click();
  await expect(page.getByRole("alert")).toContainText("another Kloster account");
  await expect(page).toHaveURL("/account/#profile");
  await expect(page.getByRole("button", { name: "Disconnect GitHub" })).toBeVisible();
  await page.getByRole("button", { name: "Disconnect Google" }).click();
  await expect(page.getByText("Done. Disconnected.")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Connect Google" })).toBeVisible();

  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download a copy" }).click();
  const file = await waiting;
  expect(file.suggestedFilename()).toBe("kloster-account.json");
  expect(JSON.parse(await readFile(await file.path(), "utf8"))).toEqual({
    account: { email: EMAIL },
  });
});

test("a person signs out other devices and goes back through the parts", async ({ page }) => {
  const server = await serve(page, true);
  await page.goto("/account/");
  await page.getByRole("link", { name: "Devices" }).click();
  await expect(page.getByText("Edge, Windows")).toBeVisible();
  await page.getByRole("button", { name: /^Sign out: Kloster app, macOS/ }).click();
  await expect(page.getByText("Done. Signed out.")).toBeVisible();
  await expect(page.getByText("Kloster app, macOS")).toHaveCount(0);
  expect(server.asked.some(({ path }) => path === "/devices/laptop")).toBe(true);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Balance" })).toBeVisible();

  server.signedIn = false;
  await page.route("**/v1/web/money", (route) =>
    route.fulfill({
      status: 401,
      json: { error: { name: "signed_out" } },
      headers: {
        "Access-Control-Allow-Origin": publishedSite,
        "Access-Control-Allow-Credentials": "true",
      },
    }),
  );
  await page.getByRole("link", { name: "Payments" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
});

for (const { id, folder } of languages) {
  test(`the account page in ${id} fits a phone and signs out`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    const server = await serve(page, true);
    await page.goto(`${folder}/account/`);
    const menu = page.getByRole("navigation").filter({ has: page.locator('[href="#usage"]') });
    for (const part of [
      "overview",
      "usage",
      "credits",
      "payments",
      "profile",
      "devices",
      "settings",
    ]) {
      await menu.locator(`[href="#${part}"]`).click();
      await expect(menu.locator("[aria-current]")).toHaveAttribute("href", `#${part}`);
      await expect(
        page.locator("section, table, li").filter({ hasText: SIGNS[part] }),
      ).not.toHaveCount(0);
      await expectNoOverflow(page, `${id} ${part}`);
      await expectAccessible(page);
      if (process.env.UI_PICTURES) {
        await page.screenshot({
          path: `${process.env.UI_PICTURES}/account-${id}-${part}-390.png`,
          fullPage: true,
        });
      }
    }
    await page
      .getByRole("button", {
        name: /^(Sign out|Выйти|Chiqish|Cerrar sesión|Çıkış yap|退出登录|Abmelden|Se déconnecter|Sair|サインアウト|로그아웃)$/,
      })
      .click();
    await expect(page.getByRole("textbox")).toBeVisible();
    expect(server.asked.map(({ path }) => path)).toContain("/sign-out");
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
  await page.goto("/account/#credits");
  await page.getByRole("button", { name: "Buy: Start" }).click();
  await expect(page.getByRole("alert")).toContainText("could not be opened");
  await expect(page).toHaveURL("/account/#credits");
});
