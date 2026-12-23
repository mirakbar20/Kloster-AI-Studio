import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FilePath } from "./file-path";

describe("FilePath", () => {
  it("is read once as a whole and keeps the file name apart from the folders", () => {
    const { container } = render(
      <button type="button">
        <FilePath path="src/auth/login-form.ts" />
      </button>,
    );

    expect(screen.getByRole("button", { name: "src/auth/login-form.ts" })).toBeInTheDocument();
    expect(
      [...container.querySelectorAll("[aria-hidden]")].map((part) => part.textContent),
    ).toEqual(["src/auth", "/login-form.ts"]);
  });

  it("shows a file without folders as it is", () => {
    render(<FilePath path="README.md" />);

    expect(screen.getByText("README.md")).toHaveAttribute("title", "README.md");
  });
});
