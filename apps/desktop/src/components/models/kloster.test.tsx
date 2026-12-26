import type { KlosterAccount, ModelInfo } from "@kloster/ai-protocol";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectKloster } from "@/components/models/connect-kloster";
import { KlosterBalance, KlosterCost } from "@/components/models/kloster-balance";
import { KlosterDelete } from "@/components/models/kloster-delete";
import { KlosterPlans } from "@/components/models/kloster-plans";
import { suggestModel } from "@/components/models/suggest-model";
import { formatBalance, formatPrice } from "@/i18n/format";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  sendKlosterCode: vi.fn(),
  signInToKloster: vi.fn(),
  getKlosterAccount: vi.fn(),
  getKlosterOffers: vi.fn(),
  buyFromKloster: vi.fn(),
  openKlosterPortal: vi.fn(),
  deleteKlosterAccount: vi.fn(),
  testProvider: vi.fn(),
  listProviderModels: vi.fn(),
  saveProviderKey: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/tauri")>()),
  isDesktopRuntime: () => true,
}));
vi.mock("@/services/ai", () => mocks);
vi.mock("@/services/kloster", () => mocks);

const model = (id: string, taskCost: number, freeCredits: boolean): ModelInfo => ({
  id,
  displayName: id,
  contextWindow: null,
  maxOutputTokens: null,
  supportsStreaming: true,
  chatCapable: true,
  taskCost,
  freeCredits,
});

const account = (free: number, paid: number, pack = 0): KlosterAccount => ({
  email: "ali@example.com",
  plan: "free",
  planUntil: null,
  credits: { free, paid, pack },
  payments: false,
  subscription: null,
});

const choose = (id: string) =>
  useUIStore.getState().setSelectedModel({ provider: "kloster", model: id, displayName: id });

describe("Kloster models", () => {
  const onConnected = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    resetUIStoreForTests();
    mocks.sendKlosterCode.mockResolvedValue(undefined);
    mocks.signInToKloster.mockResolvedValue(undefined);
    mocks.testProvider.mockResolvedValue({ ok: true, modelCount: 2, message: "" });
    mocks.getKlosterAccount.mockResolvedValue(account(230_000, 0));
    mocks.listProviderModels.mockResolvedValue({
      provider: "kloster",
      models: [model("a/cheap", 9_100, true), model("b/dear", 369_000, false)],
      fetchedAt: 1,
      cached: false,
    });
  });

  it("signs in with a code from an email and never handles a key", async () => {
    renderWithProviders(<ConnectKloster onConnected={onConnected} />);
    await userEvent.click(screen.getByRole("button", { name: "Get a code" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your email.");

    await userEvent.type(screen.getByLabelText("Email"), " ali@example.com ");
    await userEvent.click(screen.getByRole("button", { name: "Get a code" }));
    expect(await screen.findByText(/We sent a code to ali@example.com/)).toBeInTheDocument();
    expect(mocks.sendKlosterCode).toHaveBeenCalledWith("ali@example.com", "en");

    await userEvent.type(screen.getByLabelText("Code from the email"), "123456{Enter}");
    await waitFor(() => expect(onConnected).toHaveBeenCalled());
    expect(mocks.signInToKloster).toHaveBeenCalledWith("ali@example.com", "123456");
    expect(mocks.saveProviderKey).not.toHaveBeenCalled();
  });

  it("lets the person correct a wrong code or email", async () => {
    mocks.signInToKloster.mockRejectedValue({ code: "kloster_code_wrong", message: "raw" });
    renderWithProviders(<ConnectKloster onConnected={onConnected} />);
    await userEvent.type(screen.getByLabelText("Email"), "ali@example.com{Enter}");
    await userEvent.type(await screen.findByLabelText("Code from the email"), "000000{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("The code is wrong or too old.");
    expect(onConnected).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Another email" }));
    expect(screen.getByLabelText("Email")).toHaveValue("ali@example.com");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows what is left in settings", async () => {
    renderWithProviders(<KlosterBalance />);
    expect(await screen.findByText(/ali@example\.com/)).toHaveTextContent(
      "ali@example.com · $0.00 paid · $0.23 free",
    );
  });

  it("keeps plans in dollars and shows a bought pack in credits", async () => {
    mocks.getKlosterAccount.mockResolvedValue(account(30_000, 14_500_900, 9_500_900));
    choose("b/dear");
    renderWithProviders(
      <>
        <KlosterBalance />
        <KlosterCost busy={false} />
      </>,
    );
    expect(
      await screen.findByText("ali@example.com · $5.00 paid · $0.03 free · 9,500 credits"),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("≈ $0.37 per task · $5.00 + 9,500 credits left"),
    ).toBeInTheDocument();
  });

  it("does not show empty dollars next to credits", async () => {
    mocks.getKlosterAccount.mockResolvedValue(account(0, 1_000, 1_000));
    choose("b/dear");
    renderWithProviders(<KlosterCost busy={false} />);
    expect(await screen.findByText(/· 1 credit left/)).toHaveTextContent(
      "≈ 369 credits per task · 1 credit left This may not be enough for a task.",
    );
  });

  it("counts free credits only for the cheap models", async () => {
    choose("a/cheap");
    const { unmount } = renderWithProviders(<KlosterCost busy={false} />);
    expect(await screen.findByText("≈ $0.010 per task · $0.23 left")).toBeInTheDocument();
    unmount();

    choose("b/dear");
    renderWithProviders(<KlosterCost busy={false} />);
    expect(await screen.findByText(/\$0\.00 left/)).toHaveTextContent(
      "≈ $0.37 per task · $0.00 left This may not be enough for a task.",
    );
  });

  it("asks for the balance again after a task and stays away from other services", async () => {
    choose("a/cheap");
    const { rerender } = renderWithProviders(<KlosterCost busy />);
    await screen.findByText(/\$0\.23 left/);
    mocks.getKlosterAccount.mockResolvedValue(account(210_000, 0));
    rerender(<KlosterCost busy={false} />);
    expect(await screen.findByText(/\$0\.21 left/)).toBeInTheDocument();

    mocks.getKlosterAccount.mockClear();
    useUIStore
      .getState()
      .setSelectedModel({ provider: "openai", model: "a/cheap", displayName: "x" });
    await waitFor(() => expect(screen.queryByText(/left/)).toBeNull());
    expect(mocks.getKlosterAccount).not.toHaveBeenCalled();
  });

  describe("plans", () => {
    const paying = { ...account(0, 0), payments: true };

    beforeEach(() => {
      mocks.getKlosterAccount.mockResolvedValue(paying);
      mocks.buyFromKloster.mockResolvedValue(undefined);
      mocks.openKlosterPortal.mockResolvedValue(undefined);
      mocks.getKlosterOffers.mockResolvedValue({
        plans: [
          { id: "free", name: "Free", price: 0, credits: 0 },
          { id: "start", name: "Start", price: 5_000_000, credits: 3_000_000 },
        ],
        pack: { price: 13_000_000, credits: 10_000 },
      });
    });

    it("are not offered by a server that sells nothing", async () => {
      mocks.getKlosterAccount.mockResolvedValue(account(0, 0));
      renderWithProviders(<KlosterPlans />);
      await waitFor(() => expect(mocks.getKlosterAccount).toHaveBeenCalled());
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("open the browser and tell when the money has come", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      try {
        renderWithProviders(<KlosterPlans />);
        await user.click(await screen.findByRole("button", { name: "Plans and credits" }));
        expect(await screen.findByText("Start · $5.00 a month")).toBeInTheDocument();
        expect(screen.queryByText(/^Free/)).toBeNull();
        expect(screen.queryByRole("button", { name: "Manage plan and receipts" })).toBeNull();

        await user.click(screen.getByRole("button", { name: "Buy: 10,000 credits" }));
        expect(mocks.buyFromKloster).toHaveBeenCalledWith("pack");
        expect(await screen.findByText(/Finish paying in the browser/)).toBeInTheDocument();

        mocks.getKlosterAccount.mockResolvedValue({
          ...paying,
          credits: { free: 0, paid: 10_000_000, pack: 10_000_000 },
        });
        await vi.advanceTimersByTimeAsync(6_000);
        expect(await screen.findByText(/Payment received/)).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it("show the plan that is paid and lead to its page", async () => {
      const subscription = {
        plan: "start",
        status: "active",
        ends: false,
        nextPayment: "2027-01-25T10:00:00Z",
      };
      mocks.getKlosterAccount.mockResolvedValue({ ...paying, plan: "start", subscription });
      const { unmount } = renderWithProviders(<KlosterPlans />);
      expect(await screen.findByText(/^Start plan\. Next payment on .*2027/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Plans and credits" }));
      expect(await screen.findByRole("button", { name: /^Buy: 10,000/ })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Buy: Start" })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "Manage plan and receipts" }));
      expect(mocks.openKlosterPortal).toHaveBeenCalled();
      unmount();

      mocks.getKlosterAccount.mockResolvedValue({
        ...paying,
        subscription: { ...subscription, status: "on_hold" },
      });
      renderWithProviders(<KlosterPlans />);
      expect(await screen.findByText(/did not go through/)).toBeInTheDocument();
    });

    it("say why the page did not open", async () => {
      mocks.buyFromKloster.mockRejectedValue({ code: "kloster_payment_failed", message: "raw" });
      renderWithProviders(<KlosterPlans />);
      await userEvent.click(await screen.findByRole("button", { name: "Plans and credits" }));
      await userEvent.click(await screen.findByRole("button", { name: "Buy: Start" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("The payment page did not open.");
      expect(screen.queryByText(/Finish paying/)).toBeNull();
    });
  });

  describe("deleting the account", () => {
    const onDeleted = vi.fn();
    const openPanel = async () => {
      renderWithProviders(<KlosterDelete onDeleted={onDeleted} />);
      await userEvent.click(await screen.findByRole("button", { name: "Delete account" }));
    };

    beforeEach(() => {
      mocks.deleteKlosterAccount.mockResolvedValue(undefined);
      mocks.getKlosterAccount.mockResolvedValue(account(30_000, 14_500_900, 9_500_900));
    });

    it("says what is lost and waits for the email", async () => {
      await openPanel();
      expect(screen.getByText(/^You will lose \$5\.00 \+ 9,500 credits\./)).toBeInTheDocument();
      const button = screen.getByRole("button", { name: "Delete for good" });
      const field = screen.getByLabelText("To confirm, type ali@example.com");
      await userEvent.type(field, "vali@example.com{Enter}");
      expect(button).toBeDisabled();
      expect(mocks.deleteKlosterAccount).not.toHaveBeenCalled();

      await userEvent.clear(field);
      await userEvent.type(field, " Ali@example.com ");
      await userEvent.click(button);
      await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
      expect(mocks.deleteKlosterAccount).toHaveBeenCalledOnce();
    });

    it("sends the person to the plan first while it takes money", async () => {
      const subscription = { plan: "start", status: "active", ends: false, nextPayment: null };
      mocks.getKlosterAccount.mockResolvedValue({ ...account(0, 0), subscription });
      await openPanel();
      expect(screen.getByText(/^End your plan first/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Delete for good" })).toBeNull();
    });

    it("keeps the account and says why when the server refuses", async () => {
      mocks.deleteKlosterAccount.mockRejectedValue({ code: "kloster_plan_running", message: "x" });
      await openPanel();
      await userEvent.type(screen.getByRole("textbox"), "ali@example.com{Enter}");
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "End your plan first, then delete the account.",
      );
      expect(onDeleted).not.toHaveBeenCalled();
    });
  });

  it("rounds prices up and balances down", () => {
    expect(formatPrice(9_100)).toBe("$0.010");
    expect(formatPrice(361_000)).toBe("$0.37");
    expect(formatPrice(0)).toBe("$0.00");
    expect(formatBalance(229_999)).toBe("$0.22");
  });

  it("starts with a model that free credits work for", () => {
    const models = ["deepseek/deepseek-v3.2", "deepseek/deepseek-v4.1-flash", "z/other"].map((id) =>
      model(id, 1, true),
    );
    expect(suggestModel("kloster", models)?.id).toBe("deepseek/deepseek-v4.1-flash");
  });
});
