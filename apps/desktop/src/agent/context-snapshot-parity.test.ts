import { describe, expect, it } from "vitest";
import {
  CONTEXT_SNAPSHOT_MAX_CHARS,
  ContextSnapshotError,
  parseProjectContextSnapshot,
  renderProjectContextSnapshot,
  serializeProjectContextSnapshot,
  validateContextSnapshotRaw,
  type ProjectContextSnapshotV1,
} from "@kloster/agent-core";

const fingerprintA = `v2:${"a".repeat(64)}`;
const fingerprintB = `v2:${"b".repeat(64)}`;

const goldenSnapshot: ProjectContextSnapshotV1 = {
  schemaVersion: 1,
  capturedAt: 1_700_000_000_000,
  capturedBy: "native",
  workspaceFingerprint: fingerprintA,
  projectName: "Kloster Café 🚀 Demo",
  topLevelEntries: [
    "README.md",
    "src/",
    "v1.2.3.ts",
    "file name #1 & (copy) 100%.txt",
    "café notes 😀.md",
    "docs\\guide.md",
  ],
  manifests: {
    readme: true,
    git: true,
    packageJson: false,
    cargoToml: true,
    pyproject: false,
  },
  truncated: false,
  previousFingerprint: fingerprintB,
  refreshReason: "resume",
};

const goldenJson =
  `{"schemaVersion":1,"capturedAt":1700000000000,"capturedBy":"native",` +
  `"workspaceFingerprint":"${fingerprintA}","projectName":"Kloster Café 🚀 Demo",` +
  `"topLevelEntries":["README.md","src/","v1.2.3.ts","file name #1 & (copy) 100%.txt","café notes 😀.md","docs\\\\guide.md"],` +
  `"manifests":{"readme":true,"git":true,"packageJson":false,"cargoToml":true,"pyproject":false},` +
  `"truncated":false,"previousFingerprint":"${fingerprintB}","refreshReason":"resume"}`;

const baseManifests = {
  readme: true,
  git: false,
  packageJson: false,
  cargoToml: false,
  pyproject: false,
};

function snapshotRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    capturedAt: 1_700_000_000_000,
    capturedBy: "native",
    workspaceFingerprint: fingerprintA,
    projectName: "Demo",
    topLevelEntries: ["README.md"],
    manifests: baseManifests,
    truncated: false,
    ...overrides,
  };
}

function expectInvalidRaw(raw: string): void {
  expect(() => parseProjectContextSnapshot(raw)).toThrow(ContextSnapshotError);
  expect(() => validateContextSnapshotRaw(raw)).toThrow(ContextSnapshotError);
}

describe("shared project context snapshot V1 parity", () => {
  it("serializes and parses the shared golden fixture as identical compact JSON", () => {
    expect(serializeProjectContextSnapshot(goldenSnapshot)).toBe(goldenJson);
    expect(parseProjectContextSnapshot(goldenJson)).toEqual(goldenSnapshot);
    expect(validateContextSnapshotRaw(goldenJson)).toEqual({
      kind: "v1",
      snapshot: goldenSnapshot,
      serialized: goldenJson,
    });

    const rendered = renderProjectContextSnapshot(goldenJson);
    expect(rendered).toContain("Workspace metadata");
    expect(rendered).toContain("Project: Kloster Café 🚀 Demo");
    for (const entry of goldenSnapshot.topLevelEntries) {
      expect(rendered).toContain(entry);
    }
    expect(rendered).not.toContain("rootPath");
    expect(rendered).not.toMatch(/[A-Za-z]:[\\/]/);
    expectInvalidRaw(JSON.stringify(snapshotRecord({ rootPath: "C:\\secret-root" })));
  });

  it("accepts safe entry shapes including internal backslashes and one directory marker", () => {
    const validEntries = [
      "README.md",
      "src/",
      "v1.2.3.ts",
      "file name #1 & (copy) 100%.txt",
      "café notes 😀.md",
      "docs\\guide.md",
      "a\\b/c",
      "a/b/",
      "😀".repeat(200),
    ];
    for (const entry of validEntries) {
      const raw = JSON.stringify(snapshotRecord({ topLevelEntries: [entry] }));
      expect(parseProjectContextSnapshot(raw).topLevelEntries).toEqual([entry]);
      expect(validateContextSnapshotRaw(raw).kind).toBe("v1");
    }

    for (const projectName of ["Kloster Café 🚀", "😀".repeat(200)]) {
      const raw = JSON.stringify(snapshotRecord({ projectName }));
      expect(parseProjectContextSnapshot(raw).projectName).toBe(projectName);
    }
  });

  it("rejects the shared invalid entry matrix", () => {
    const invalidEntries = [
      "",
      "/etc/passwd",
      "\\Windows\\System32",
      "\\\\server\\share",
      "C:/x",
      "C:x",
      "c:\\x",
      ".",
      "..",
      "a/./b",
      "a/../b",
      "a\\..\\b",
      "./",
      "../",
      "a//b",
      "a\\\\b",
      "a/b//",
      "src\\",
      "a/b\\",
      "x".repeat(201),
      "😀".repeat(201),
      "bad\nentry",
      "bad\tentry",
      ...["\u0000", "\u0007", "\u001f", "\u007f", "\u0080", "\u0085", "\u009f"].map(
        (control) => `bad${control}entry`,
      ),
    ];
    for (const entry of invalidEntries) {
      expectInvalidRaw(JSON.stringify(snapshotRecord({ topLevelEntries: [entry] })));
    }
  });

  it("rejects invalid project names and controls", () => {
    const invalidNames = [
      "",
      "   ",
      "\t",
      "\u00a0",
      "bad\nname",
      "bad\rname",
      "bad\tname",
      "bad\u0000name",
      "bad\u007fname",
      "bad\u0080name",
      "bad\u009fname",
      "x".repeat(201),
      "😀".repeat(201),
    ];
    for (const projectName of invalidNames) {
      expectInvalidRaw(JSON.stringify(snapshotRecord({ projectName })));
    }
  });

  it("rejects invalid structure, bounds, manifests, fingerprints and capturedAt", () => {
    const manifestsMissingReadme = {
      git: false,
      packageJson: false,
      cargoToml: false,
      pyproject: false,
    };
    const invalidRecords: Array<Record<string, unknown>> = [
      snapshotRecord({ schemaVersion: 0 }),
      snapshotRecord({ schemaVersion: 2 }),
      snapshotRecord({ schemaVersion: "1" }),
      snapshotRecord({ capturedBy: "renderer" }),
      snapshotRecord({ workspaceFingerprint: "v2:abc" }),
      snapshotRecord({ workspaceFingerprint: `v2:${"A".repeat(64)}` }),
      snapshotRecord({ workspaceFingerprint: `v1:${"a".repeat(64)}` }),
      snapshotRecord({ previousFingerprint: "v2:bad" }),
      snapshotRecord({ refreshReason: "other" }),
      snapshotRecord({ capturedAt: -1 }),
      snapshotRecord({ capturedAt: 9_007_199_254_740_992 }),
      snapshotRecord({ capturedAt: 1.5 }),
      snapshotRecord({ capturedAt: "1700000000000" }),
      snapshotRecord({ extra: true }),
      snapshotRecord({ rootPath: "C:\\project" }),
      snapshotRecord({ truncated: "false" }),
      snapshotRecord({ topLevelEntries: "README.md" }),
      snapshotRecord({ topLevelEntries: Array.from({ length: 61 }, (_, index) => `file-${index}.txt`) }),
      snapshotRecord({
        topLevelEntries: Array.from({ length: 60 }, () => '"'.repeat(200)),
      }),
      snapshotRecord({ manifests: null }),
      snapshotRecord({ manifests: [] }),
      snapshotRecord({ manifests: { ...baseManifests, extra: true } }),
      snapshotRecord({ manifests: { ...baseManifests, readme: "yes" } }),
      snapshotRecord({ manifests: manifestsMissingReadme }),
    ];
    for (const record of invalidRecords) {
      expectInvalidRaw(JSON.stringify(record));
    }

    for (const malformed of [
      "{bad",
      '{"schemaVersion":1',
      '{"schemaVersion":1,}',
      "[]",
      "[1,2]",
      '{"schemaVersion":1}',
    ]) {
      expectInvalidRaw(malformed);
    }
  });

  it("accepts absent and null optionals while validating present optionals", () => {
    const base = parseProjectContextSnapshot(JSON.stringify(snapshotRecord()));
    expect("previousFingerprint" in base).toBe(false);
    expect("refreshReason" in base).toBe(false);

    const rawWithNulls = JSON.stringify(
      snapshotRecord({ previousFingerprint: null, refreshReason: null }),
    );
    const validated = validateContextSnapshotRaw(rawWithNulls);
    expect(validated.kind).toBe("v1");
    if (validated.kind !== "v1") return;
    expect(validated.snapshot).toEqual(base);
    expect(validated.serialized).not.toContain("previousFingerprint");
    expect(validated.serialized).not.toContain("refreshReason");

    const withOptionals = parseProjectContextSnapshot(
      JSON.stringify(
        snapshotRecord({
          previousFingerprint: fingerprintB,
          refreshReason: "workspace_changed",
        }),
      ),
    );
    expect(withOptionals.previousFingerprint).toBe(fingerprintB);
    expect(withOptionals.refreshReason).toBe("workspace_changed");
  });

  it("accepts legacy plain text with allowed whitespace controls and rejects other controls", () => {
    expect(validateContextSnapshotRaw(null)).toEqual({ kind: "empty" });
    expect(validateContextSnapshotRaw(undefined)).toEqual({ kind: "empty" });
    expect(validateContextSnapshotRaw("")).toEqual({ kind: "empty" });
    expect(validateContextSnapshotRaw("   \n\t ")).toEqual({ kind: "empty" });

    const legacyText = "line one\nline two\r\n\tindented";
    expect(validateContextSnapshotRaw(legacyText)).toEqual({
      kind: "legacy",
      text: legacyText,
    });

    const maxLegacy = "x".repeat(CONTEXT_SNAPSHOT_MAX_CHARS);
    expect(validateContextSnapshotRaw(maxLegacy)).toEqual({
      kind: "legacy",
      text: maxLegacy,
    });
    expect(() =>
      validateContextSnapshotRaw("x".repeat(CONTEXT_SNAPSHOT_MAX_CHARS + 1)),
    ).toThrow(ContextSnapshotError);

    const disallowedControls = [
      "\u0000",
      "\u0001",
      "\u0007",
      "\u0008",
      "\u000b",
      "\u000c",
      "\u000e",
      "\u001f",
      "\u007f",
      "\u0080",
      "\u0085",
      "\u009b",
      "\u009f",
    ];
    for (const control of disallowedControls) {
      expect(() => validateContextSnapshotRaw(`legacy${control}snapshot`)).toThrow(
        ContextSnapshotError,
      );
    }
  });

  it("accepts the native-style named fixture without exposing an absolute root", () => {
    const nativeLikeJson = JSON.stringify(
      snapshotRecord({
        projectName: goldenSnapshot.projectName,
        topLevelEntries: goldenSnapshot.topLevelEntries,
        manifests: goldenSnapshot.manifests,
      }),
    );
    const rendered = renderProjectContextSnapshot(nativeLikeJson);
    for (const entry of goldenSnapshot.topLevelEntries) {
      expect(rendered).toContain(entry);
    }
    expect(rendered).not.toContain("rootPath");
    expect(rendered).not.toContain("C:\\");
    expect(rendered).not.toMatch(/[A-Za-z]:[\\/]/);
  });
});
