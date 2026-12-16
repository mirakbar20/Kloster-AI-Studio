import { describe, expect, it } from "vitest";
import { parseTestSummary } from "@/lib/test-summary";

describe("parseTestSummary", () => {
  it("aggregates cargo test result lines", () => {
    expect(
      parseTestSummary(
        "test result: ok. 12 passed; 0 failed; 1 ignored;\n---- failing_case stdout ----\ntest result: FAILED. 3 passed; 1 failed; 0 ignored;",
      ),
    ).toEqual({
      passed: 15,
      failed: 1,
      ignored: 1,
      skipped: 0,
      failures: ["failing_case"],
    });
  });

  it("parses vitest and jest summary lines", () => {
    expect(
      parseTestSummary(
        " FAIL  src/foo.test.ts > renders panel\nTest Files  3 passed (3)\nTests  1 failed | 58 passed (59)",
      ),
    ).toEqual({
      passed: 58,
      failed: 1,
      ignored: 0,
      skipped: 0,
      failures: ["src/foo.test.ts > renders panel"],
    });
  });

  it("parses pytest summary lines", () => {
    expect(
      parseTestSummary(
        "FAILED tests/test_api.py::test_rejects_traversal - AssertionError\n==== 7 passed, 2 failed, 1 skipped in 0.42s ====",
      ),
    ).toEqual({
      passed: 7,
      failed: 2,
      ignored: 0,
      skipped: 1,
      failures: ["tests/test_api.py::test_rejects_traversal"],
    });
  });

  it("returns null for unrelated output", () => {
    expect(parseTestSummary("build succeeded\nall good")).toBeNull();
    expect(parseTestSummary(null)).toBeNull();
  });
});
