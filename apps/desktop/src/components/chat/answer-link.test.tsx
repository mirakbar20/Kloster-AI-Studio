import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Markdown } from "@/components/chat/markdown";

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));

describe("links in an answer", () => {
  beforeEach(() => {
    mocks.invoke.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(window, "__TAURI_INTERNALS__", { configurable: true, value: {} });
  });

  afterEach(() => {
    Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
  });

  it("asks the host to open a web page, by mouse and by keyboard", async () => {
    const user = userEvent.setup();
    render(<Markdown content="Read [the guide](https://react.dev/learn)." />);
    const link = screen.getByRole("link", { name: "the guide" });

    expect(fireEvent.click(link)).toBe(false);
    expect(mocks.invoke).toHaveBeenLastCalledWith("open_link", {
      address: "https://react.dev/learn",
    });

    link.focus();
    await user.keyboard("{Enter}");
    expect(mocks.invoke).toHaveBeenCalledTimes(2);

    fireEvent(link, new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }));
    expect(mocks.invoke).toHaveBeenCalledTimes(3);
    fireEvent(link, new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 2 }));
    expect(mocks.invoke).toHaveBeenCalledTimes(3);
  });

  it("stays quiet after a no and explains a failure", async () => {
    render(<Markdown content="https://example.com" />);
    const link = screen.getByRole("link");

    mocks.invoke.mockRejectedValueOnce({ code: "approval_declined", message: "No." });
    fireEvent.click(link);
    await waitFor(() => expect(mocks.invoke).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    mocks.invoke.mockRejectedValueOnce({ code: "link_not_opened", message: "Raw." });
    fireEvent.click(link);
    expect(await screen.findByRole("alert")).toHaveTextContent("The browser did not open.");
  });

  it("shows a file or a mail address as a text, because it leads nowhere", () => {
    render(<Markdown content="[main](src/main.ts) and [mail](mailto:a@example.com)" />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("main")).toHaveAttribute("title", "src/main.ts");
  });

  it("leaves the link to the browser outside the desktop app", () => {
    Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
    render(<Markdown content="https://example.com" />);

    expect(fireEvent.click(screen.getByRole("link"))).toBe(true);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});
