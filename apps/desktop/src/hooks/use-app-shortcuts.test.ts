import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useAppShortcuts } from "@/hooks/use-app-shortcuts";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";

function pressKey(key: string, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...options,
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

describe("useAppShortcuts", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
  });

  it("starts a new task with Ctrl+N", () => {
    const { unmount } = renderHook(() => useAppShortcuts());
    useUIStore.getState().setActiveProjectId("project-1");
    useUIStore.getState().setActiveChatId("chat-1");
    useUIStore.getState().setView("projects");
    useUIStore.getState().setMobileSidebarOpen(true);

    const event = pressKey("n", { ctrlKey: true });

    expect(event.defaultPrevented).toBe(true);
    const state = useUIStore.getState();
    expect(state.view).toBe("chat");
    expect(state.activeChatId).toBeNull();
    expect(state.mobileSidebarOpen).toBe(false);
    expect(state.activeProjectId).toBe("project-1");
    unmount();
  });

  it("toggles panels and opens settings while ignoring modified keys", () => {
    const { unmount } = renderHook(() => useAppShortcuts());

    pressKey("b", { ctrlKey: true });
    expect(useUIStore.getState().sidebarCollapsed).toBe(true);

    pressKey("b", { ctrlKey: true, shiftKey: true });
    expect(useUIStore.getState().rightPanelOpen).toBe(true);

    pressKey(",", { ctrlKey: true });
    expect(useUIStore.getState().view).toBe("settings");

    pressKey("n", { ctrlKey: true, altKey: true });
    expect(useUIStore.getState().view).toBe("settings");

    pressKey("n", { ctrlKey: true, shiftKey: true });
    expect(useUIStore.getState().view).toBe("chat");

    unmount();
  });
});
