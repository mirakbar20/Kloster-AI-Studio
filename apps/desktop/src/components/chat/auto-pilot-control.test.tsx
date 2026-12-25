import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AutoPilotControl } from "@/components/chat/auto-pilot-control";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";

describe("AutoPilotControl", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
  });

  afterEach(() => {
    resetUIStoreForTests();
  });

  it("turns on only after the person accepts the risk", async () => {
    const user = userEvent.setup();
    render(<AutoPilotControl />);

    const trigger = screen.getByRole("button", { name: "Autopilot" });
    expect(trigger).toHaveAttribute("aria-pressed", "false");
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Turn on Autopilot?" });
    expect(dialog).toHaveTextContent(/not responsible/);
    expect(dialog).toHaveTextContent(/turns off when the app closes/);
    const enable = screen.getByRole("button", { name: "Turn on Autopilot" });
    expect(enable).toBeDisabled();
    expect(useUIStore.getState().autoPilot).toBe(false);

    await user.click(
      screen.getByRole("checkbox", {
        name: /I understand the risk and accept full responsibility/,
      }),
    );
    expect(enable).toBeEnabled();
    await user.click(enable);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(useUIStore.getState().autoPilot).toBe(true);
    expect(screen.getByRole("button", { name: "Autopilot is on" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("turns off again on a click and does not persist across stores", async () => {
    const user = userEvent.setup();
    useUIStore.getState().enableAutoPilot();
    render(<AutoPilotControl />);

    await user.click(screen.getByRole("button", { name: "Autopilot is on" }));
    expect(useUIStore.getState().autoPilot).toBe(false);
    expect(localStorage.getItem("kloster.ui.v1") ?? "").not.toContain('"autoPilot":true');
  });

  it("closes without accepting on Escape", async () => {
    const user = userEvent.setup();
    render(<AutoPilotControl />);
    await user.click(screen.getByRole("button", { name: "Autopilot" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(useUIStore.getState().autoPilot).toBe(false);
  });
});
