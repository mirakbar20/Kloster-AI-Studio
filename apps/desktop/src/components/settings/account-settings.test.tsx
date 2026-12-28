import type { KlosterAccount } from "@kloster/ai-protocol";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsView } from "@/app/views/settings-view";
import { Sidebar } from "@/components/layout/sidebar";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  listAiProviders: vi.fn(),
  listProviderModels: vi.fn(),
  removeProviderCredentials: vi.fn(),
  testProvider: vi.fn(),
  getKlosterAccount: vi.fn(),
  getKlosterOffers: vi.fn(),
  sendKlosterCode: vi.fn(),
  signInToKloster: vi.fn(),
  listKlosterWays: vi.fn(),
  deleteKlosterAccount: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/tauri")>()),
  isDesktopRuntime: () => true,
}));
vi.mock("@/services/ai", () => mocks);
vi.mock("@/services/kloster", () => mocks);

const account: KlosterAccount = {
  email: "ali@example.com",
  plan: "free",
  planUntil: null,
  credits: { free: 30_000, paid: 14_500_900, pack: 9_500_900 },
  payments: false,
  subscription: null,
  month: [{ model: "a/dear", requests: 1, cost: 1_340_000 }],
};

const offer = (configured: boolean) =>
  mocks.listAiProviders.mockResolvedValue([
    { id: "kloster", displayName: "Kloster", description: "", configured, baseUrl: null },
  ]);

const show = () =>
  renderWithProviders(
    <>
      <Sidebar />
      <SettingsView />
    </>,
  );

describe("the account", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    resetUIStoreForTests();
    offer(true);
    mocks.getKlosterAccount.mockResolvedValue(account);
    mocks.listKlosterWays.mockResolvedValue([]);
    mocks.removeProviderCredentials.mockResolvedValue(undefined);
  });

  it("is not in a version without a Kloster server", async () => {
    mocks.listAiProviders.mockResolvedValue([]);
    useUIStore.getState().openSettings("account");
    show();
    expect(await screen.findByRole("heading", { name: "General" })).toBeInTheDocument();
    await waitFor(() => expect(mocks.listAiProviders).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Account" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
  });

  it("opens from the sidebar and shows the balance and the spending", async () => {
    show();
    await userEvent.click(await screen.findByRole("button", { name: "ali@example.com, Account" }));
    expect(screen.getByRole("heading", { name: "Account" })).toBeInTheDocument();
    expect(screen.getByText("Free plan")).toBeInTheDocument();
    expect(screen.getByText("5,000")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("9,500")).toBeInTheDocument();
    expect(screen.getByText("a/dear").closest("li")).toHaveTextContent(
      "a/dear1 request1,340 credits",
    );
  });

  it("signs out, forgets the model, and offers to sign in", async () => {
    useUIStore
      .getState()
      .setSelectedModel({ provider: "kloster", model: "a/dear", displayName: "Dear" });
    useUIStore.getState().openSettings("account");
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(mocks.removeProviderCredentials).not.toHaveBeenCalled();
    offer(false);
    await userEvent.click(screen.getAllByRole("button", { name: "Sign out" })[1]);
    expect(await screen.findByText("You are signed out of Kloster.")).toBeInTheDocument();
    expect(mocks.removeProviderCredentials).toHaveBeenCalledWith("kloster");
    expect(await screen.findByLabelText("Email")).toBeInTheDocument();
    expect(useUIStore.getState().selectedModel).toBeNull();
    expect(screen.queryByText(/ali@example\.com/)).toBeNull();
  });

  it("asks to sign in again when the server no longer knows the session", async () => {
    mocks.getKlosterAccount.mockRejectedValue({ code: "kloster_signed_out", message: "raw" });
    useUIStore.getState().openSettings("account");
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Sign in again" }));
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });
});
