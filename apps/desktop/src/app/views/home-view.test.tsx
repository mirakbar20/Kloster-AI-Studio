import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { HomeView } from "@/app/views/home-view";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

describe("HomeView", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
  });

  it("opens Chat from the honest task CTA and clears the active chat", async () => {
    const user = userEvent.setup();
    useUIStore.getState().setActiveProjectId("project-1");
    useUIStore.getState().setActiveChatId("chat-1");
    useUIStore.getState().setView("home");

    renderWithProviders(<HomeView />);

    expect(screen.queryByLabelText("Describe a task")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open Chat to start a task" }));

    const state = useUIStore.getState();
    expect(state.view).toBe("chat");
    expect(state.activeChatId).toBeNull();
    expect(state.activeProjectId).toBe("project-1");
  });

  it("persists the mode chosen from the mode cards", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HomeView />);

    await user.click(screen.getByRole("button", { name: /Propose focused patches/ }));

    expect(useUIStore.getState().composerMode).toBe("edit");
    const stored = JSON.parse(localStorage.getItem("kloster.ui.v1") ?? "{}") as {
      state?: Record<string, unknown>;
    };
    expect(stored.state?.composerMode).toBe("edit");
  });
});
