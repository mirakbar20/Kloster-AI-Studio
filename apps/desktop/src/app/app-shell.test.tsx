import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { AppShell } from "@/app/app-shell";
import { resetUIStoreForTests } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

describe("AppShell", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
  });

  it("renders the workspace and navigates between views", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppShell />);

    expect(
      screen.getByRole("heading", { name: "Kloster runs in the desktop app", level: 1 }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Projects" }));
    expect(await screen.findByRole("heading", { name: "Projects" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(await screen.findByRole("heading", { name: "Settings", level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "General" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "About Kloster" }));
    expect(await screen.findByText("Browser preview")).toBeInTheDocument();
  });
});
