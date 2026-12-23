import { beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopOnlyError } from "@/services/tauri";
import { checkForUpdate, getUpdateInfo, installUpdate } from "@/services/updates";

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: mocks.invoke,
  Channel: class {
    onmessage: ((message: unknown) => void) | null = null;
  },
}));

describe("update service", () => {
  beforeEach(() => {
    Object.defineProperty(window, "__TAURI_INTERNALS__", { configurable: true, value: {} });
    mocks.invoke.mockReset().mockResolvedValue(null);
  });

  it("asks the host", async () => {
    await getUpdateInfo();
    await checkForUpdate();

    expect(mocks.invoke.mock.calls).toEqual([
      ["get_update_info", undefined],
      ["check_for_update", undefined],
    ]);
  });

  it("names the version that the person saw, and passes the progress on", async () => {
    const onProgress = vi.fn();
    mocks.invoke.mockImplementation(async (_command, args) => {
      args.onProgress.onmessage({ percent: 7 });
    });

    await installUpdate("0.2.0", onProgress);

    expect(mocks.invoke).toHaveBeenCalledWith("install_update", {
      version: "0.2.0",
      onProgress: expect.anything(),
    });
    expect(onProgress).toHaveBeenCalledWith({ percent: 7 });
  });

  it("does nothing in a browser", async () => {
    Reflect.deleteProperty(window, "__TAURI_INTERNALS__");

    await expect(checkForUpdate()).rejects.toBeInstanceOf(DesktopOnlyError);
  });
});
