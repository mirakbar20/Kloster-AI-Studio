import { describe, expect, it } from "vitest";
import cases from "@/lib/sensitive-file-cases.json";
import { isSensitiveFileName, isSensitivePath } from "@/lib/sensitive-files";

describe("sensitive files", () => {
  it.each(cases.sensitive)("blocks %s", (name) => {
    expect(isSensitiveFileName(name)).toBe(true);
  });

  it.each(cases.allowed)("allows %s", (name) => {
    expect(isSensitiveFileName(name)).toBe(false);
  });

  it("checks every path segment", () => {
    expect(isSensitivePath("infra\\.kube\\config")).toBe(true);
    expect(isSensitivePath("src/app/main.ts")).toBe(false);
  });
});
