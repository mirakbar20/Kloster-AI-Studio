import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppErrorBoundary } from "@/app/app-error-boundary";

function BrokenWorkspace(): never {
  throw new Error("workspace crashed");
}

describe("AppErrorBoundary", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a recoverable workspace fallback when a child crashes", () => {
    render(
      <AppErrorBoundary>
        <BrokenWorkspace />
      </AppErrorBoundary>,
    );

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(screen.getByText(/local files are untouched/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload workspace" })).toBeInTheDocument();
  });
});
