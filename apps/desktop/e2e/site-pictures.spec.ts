import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  BASE_TIME,
  CHAT_ID,
  DurableMockBackend,
  makeCommand,
  makeOperation,
  makeRun,
  makeUserMessage,
  openDurableWorkspace,
  PROJECT_ID,
} from "./fixtures/durable-workflow";

/**
 * Takes the pictures of the app for the website: the real interface with an example project.
 * It runs only on request, from apps/desktop:
 *
 *   $env:SITE_PICTURES = "C:/some/folder"; pnpm exec playwright test site-pictures
 *
 * Save the PNG files as WebP in apps/site/public/images/<language>.
 */
const folder = process.env.SITE_PICTURES;
test.skip(!folder, "Set SITE_PICTURES to a folder to take the pictures.");
test.use({ deviceScaleFactor: 2 });

const PATH = "src/auth/login-form.ts";
const before = `import { api } from "../lib/api";
import { track } from "../lib/track";
import { fail, type Result } from "../lib/result";
import { isEmail } from "../lib/is-email";

const LOGIN_PATH = "/login";

/** What a person types into the login form. */
export interface LoginForm {
  email: string;
  password: string;
}


/** Sends the login form. */
export async function submitLogin(form: LoginForm): Promise<Result> {
  track("login");
  return api.post(LOGIN_PATH, form);
}

export function resetLogin(): LoginForm {
  return { email: "", password: "" };
}
`;
const after = before.replace(
  "  return api.post(LOGIN_PATH, form);\n",
  `  if (!isEmail(form.email)) {
    return fail("email", "Enter a valid email address");
  }
  if (!form.password) {
    return fail("password", "Enter your password");
  }
  return api.post(LOGIN_PATH, { ...form, email: form.email.trim() });
`,
);

const texts = {
  en: {
    model: "Your model",
    reject: "Reject",
    message: "Check the email and password before the login form is sent",
    chats: [
      "Check the login form",
      "Explain the checkout total",
      "Rename the cart helpers",
      "Why does the search test fail?",
    ],
  },
  ru: {
    model: "Ваша модель",
    reject: "Отклонить",
    message: "Проверь почту и пароль, прежде чем отправлять форму входа",
    chats: [
      "Проверка формы входа",
      "Как считается итог заказа",
      "Новые имена для функций корзины",
      "Почему падает тест поиска?",
    ],
  },
  uz: {
    model: "Sizning modelingiz",
    reject: "Rad etish",
    message: "Kirish formasi yuborilishidan oldin email va parolni tekshir",
    chats: [
      "Kirish formasini tekshirish",
      "Buyurtma summasi qanday hisoblanadi",
      "Savat funksiyalari nomini almashtirish",
      "Qidiruv testi nega oʻtmayapti?",
    ],
  },
  es: {
    model: "Tu modelo",
    reject: "Rechazar",
    message: "Comprueba el correo y la contraseña antes de enviar el formulario de acceso",
    chats: [
      "Comprobar el formulario de acceso",
      "Explicar el total del pedido",
      "Renombrar las funciones del carrito",
      "¿Por qué falla la prueba de búsqueda?",
    ],
  },
  tr: {
    model: "Modeliniz",
    reject: "Reddet",
    message: "Giriş formu gönderilmeden önce e-postayı ve parolayı denetle",
    chats: [
      "Giriş formunu denetle",
      "Sipariş toplamını açıkla",
      "Sepet işlevlerini yeniden adlandır",
      "Arama testi neden başarısız?",
    ],
  },
  zh: {
    model: "您的模型",
    reject: "拒绝",
    message: "发送登录表单之前，检查邮箱和密码",
    chats: ["检查登录表单", "解释订单总额怎样计算", "给购物车函数改名", "搜索测试为什么失败？"],
  },
  de: {
    model: "Dein Modell",
    reject: "Ablehnen",
    message: "Prüfe E-Mail und Passwort, bevor das Anmeldeformular gesendet wird",
    chats: [
      "Anmeldeformular prüfen",
      "Summe der Bestellung erklären",
      "Funktionen des Warenkorbs umbenennen",
      "Warum schlägt der Suchtest fehl?",
    ],
  },
  fr: {
    model: "Votre modèle",
    reject: "Refuser",
    message: "Vérifie l’e-mail et le mot de passe avant l’envoi du formulaire de connexion",
    chats: [
      "Vérifier le formulaire de connexion",
      "Expliquer le total de la commande",
      "Renommer les fonctions du panier",
      "Pourquoi le test de recherche échoue ?",
    ],
  },
  pt: {
    model: "O seu modelo",
    reject: "Recusar",
    message: "Confira o e-mail e a senha antes de enviar o formulário de login",
    chats: [
      "Conferir o formulário de login",
      "Explicar o total do pedido",
      "Renomear as funções do carrinho",
      "Por que o teste de busca falha?",
    ],
  },
  ja: {
    model: "あなたのモデル",
    reject: "却下",
    message: "ログインフォームを送信する前に、メールアドレスとパスワードを確認して",
    chats: [
      "ログインフォームを確認する",
      "注文合計の計算を説明する",
      "カートの関数名を変える",
      "検索テストはなぜ失敗する？",
    ],
  },
  ko: {
    model: "내 모델",
    reject: "거부",
    message: "로그인 양식을 보내기 전에 이메일과 비밀번호를 확인해 줘",
    chats: [
      "로그인 양식 확인",
      "주문 합계 계산 설명",
      "장바구니 함수 이름 바꾸기",
      "검색 테스트는 왜 실패할까?",
    ],
  },
};

const steps = [
  "project_info",
  `read_file ${PATH} (start 1, count 200)`,
  "read_file src/lib/result.ts (start 1, count 200)",
  'search_files "isEmail" in . (glob none, limit 50)',
];

class ExampleBackend extends DurableMockBackend {
  constructor(private readonly text: (typeof texts)["en"]) {
    super({
      runs: [
        makeRun({ status: "awaiting_approval", runVersion: 4, stepsUsed: 2, goal: text.message }),
      ],
      operations: [makeOperation({ relativePath: PATH, runVersion: 4 })],
      operationExtras: { "op-1": { baseContent: before, proposedContent: after } },
      commands: [makeCommand({ program: "pnpm", arguments: ["test"], runVersion: 4 })],
      messages: [makeUserMessage({ content: text.message })],
    });
  }

  override async invoke(cmd: string, args: unknown): Promise<unknown> {
    const answer = await super.invoke(cmd, args);

    switch (cmd) {
      case "list_projects":
        return [{ ...this.project, name: "webshop", rootPath: "C:\\projects\\webshop" }];
      case "list_chats":
        return this.text.chats.map((title, index) => ({
          ...this.chat,
          id: index === 0 ? CHAT_ID : `example-${index}`,
          projectId: PROJECT_ID,
          title,
          updatedAt: BASE_TIME - index * 60_000,
        }));
      case "list_ai_providers":
        return [{ id: "openai", configured: true, updatedAt: BASE_TIME }];
      case "get_durable_run_timeline":
        return {
          ...(answer as object),
          activity: steps.map((title, index) => ({
            id: `step-${index}`,
            kind: "tool",
            title,
            detail: null,
            status: "ok",
            timestamp: BASE_TIME + index,
          })),
        };
      default:
        return answer;
    }
  }
}

for (const language of [
  "en",
  "ru",
  "uz",
  "es",
  "tr",
  "zh",
  "de",
  "fr",
  "pt",
  "ja",
  "ko",
] as const) {
  for (const { name, width, height } of [
    { name: "app", width: 1280, height: 760 },
    { name: "app-phone", width: 390, height: 880 },
  ]) {
    test(`${name} in ${language}`, async ({ page }) => {
      const text = texts[language];
      await page.clock.setFixedTime(BASE_TIME + 60_000);
      await page.setViewportSize({ width, height });
      await openDurableWorkspace(page, new ExampleBackend(text), {
        language,
        selectedModel: { provider: "openai", model: "your-model", displayName: text.model },
      });

      if (width < 768) {
        await page.locator("header button").first().click();
      }

      const sidebar = page.locator("aside").first();
      await sidebar.getByRole("button", { name: new RegExp(text.chats[0]) }).click();
      await expect(page.locator("[data-decision-toggle]")).toHaveCount(2);
      const code = page.getByText("Enter a valid email address");

      if (!(await code.isVisible())) {
        await page.locator("[data-decision-toggle]").first().click();
      }

      await expect(code).toBeVisible();
      await page
        .getByRole("button", { name: text.reject, exact: true })
        .evaluate((button) => button.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(folder!, `${language}-${name}.png`) });
    });
  }
}

const IDS = ["anthropic", "openai", "google", "openrouter", "ollama", "openai-compatible"];

class NewComputer extends DurableMockBackend {
  override async invoke(cmd: string, args: unknown): Promise<unknown> {
    return cmd === "list_ai_providers"
      ? IDS.map((id) => ({ id, capabilities: {}, configured: false, baseUrl: null }))
      : super.invoke(cmd, args);
  }
}

for (const [language, title] of [
  ["en", "Connect a model"],
  ["ru", "Подключите модель"],
  ["uz", "Modelni ulang"],
  ["es", "Conectar un modelo"],
  ["tr", "Model bağlayın"],
  ["zh", "连接模型"],
  ["de", "Modell verbinden"],
  ["fr", "Connecter un modèle"],
  ["pt", "Conectar um modelo"],
  ["ja", "モデルを接続"],
  ["ko", "모델 연결"],
] as const) {
  for (const { name, width, side } of [
    { name: "start-2", width: 1280, side: 32 },
    { name: "start-2-phone", width: 390, side: 8 },
  ]) {
    test(`${name} in ${language}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 640 ? 1060 : 1000 });
      await openDurableWorkspace(page, new NewComputer(), {
        setupDone: false,
        selectedModel: null,
        activeChatId: null,
        language,
      });
      const step = page.getByRole("listitem").filter({ hasText: title });
      await expect(step.getByRole("radio")).toHaveCount(IDS.length);
      await page.waitForTimeout(400);
      const box = (await step.boundingBox())!;
      await page.screenshot({
        path: join(folder!, `${language}-${name}.png`),
        clip: {
          x: box.x - side,
          y: box.y - 20,
          width: box.width + side * 2,
          height: box.height + 40,
        },
      });
    });
  }
}
