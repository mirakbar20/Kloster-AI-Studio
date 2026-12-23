import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { PACKAGES } from "./packages.mjs";
import {
  checkTag,
  collectPackages,
  finishRelease,
  projectVersion,
  updateManifest,
} from "./release.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const release = {
  version: "1.2.3",
  repository: "owner/name",
  notes: "Better.\n",
  date: new Date("2026-12-23T10:00:00Z"),
};
let directory;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "kloster-release-"));
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

function put(path, content = path) {
  const file = join(directory, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

test("every file of the project names the same version", () => {
  assert.match(projectVersion(root), /^\d+\.\d+\.\d+/);
});

test("different versions stop the release", () => {
  put("package.json", '{"version":"1.2.3"}');
  put("apps/desktop/package.json", '{"version":"1.2.3"}');
  put("apps/desktop/src-tauri/tauri.conf.json", '{"version":"1.2.4"}');
  put("apps/desktop/src-tauri/Cargo.toml", '[package]\nversion = "1.2.3"\n');
  assert.throws(() => projectVersion(directory), /tauri\.conf\.json: 1\.2\.4/);
});

test("the tag must be the version", () => {
  assert.doesNotThrow(() => checkTag("v1.2.3", "1.2.3"));
  assert.throws(() => checkTag("v1.2.4", "1.2.3"), /Expected v1\.2\.3/);
});

test("packages get names without a version, together with their signatures", () => {
  put("bundle/nsis/Kloster AI Studio_1.2.3_x64-setup.exe", "installer");
  put("bundle/nsis/Kloster AI Studio_1.2.3_x64-setup.exe.sig", "signature");
  const out = join(directory, "out");

  assert.deepEqual(
    collectPackages({ target: "windows-x64", bundle: join(directory, "bundle"), out }),
    ["Kloster-AI-Studio-windows-x64-setup.exe", "Kloster-AI-Studio-windows-x64-setup.exe.sig"],
  );
  assert.equal(
    readFileSync(join(out, "Kloster-AI-Studio-windows-x64-setup.exe"), "utf8"),
    "installer",
  );
});

test("a missing package stops the release, the archive for updates may be absent", () => {
  put("bundle/dmg/Kloster AI Studio_1.2.3_aarch64.dmg");
  const bundle = join(directory, "bundle");
  const out = join(directory, "out");

  assert.deepEqual(collectPackages({ target: "macos-arm64", bundle, out }), [
    "Kloster-AI-Studio-macos-arm64.dmg",
  ]);
  assert.throws(() => collectPackages({ target: "linux-x64", bundle, out }), /AppImage/);
  assert.throws(() => collectPackages({ target: "beos", bundle, out }), /Unknown target/);
});

test("the update file names signed packages only", () => {
  put("Kloster-AI-Studio-windows-x64-setup.exe");
  put("Kloster-AI-Studio-windows-x64-setup.exe.sig", "c2ln\n");
  put("Kloster-AI-Studio-linux-x64.deb");

  assert.deepEqual(updateManifest({ directory, ...release }), {
    version: "1.2.3",
    notes: "Better.",
    pub_date: "2026-12-23T10:00:00.000Z",
    platforms: {
      "windows-x86_64": {
        signature: "c2ln",
        url: "https://github.com/owner/name/releases/download/v1.2.3/Kloster-AI-Studio-windows-x64-setup.exe",
      },
    },
  });
});

test("a release without the update key has checksums and no update file", () => {
  put("Kloster-AI-Studio-linux-x64.deb", "abc");

  assert.deepEqual(finishRelease({ directory, ...release }), [
    "Kloster-AI-Studio-linux-x64.deb",
    "SHA256SUMS",
  ]);
  assert.equal(
    readFileSync(join(directory, "SHA256SUMS"), "utf8"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  Kloster-AI-Studio-linux-x64.deb\n",
  );
});

test("signatures are not uploaded as separate files", () => {
  put("Kloster-AI-Studio-linux-x64.AppImage");
  put("Kloster-AI-Studio-linux-x64.AppImage.sig", "c2ln");

  assert.deepEqual(finishRelease({ directory, ...release }), [
    "Kloster-AI-Studio-linux-x64.AppImage",
    "SHA256SUMS",
    "latest.json",
  ]);
});

test("an empty folder is not a release", () => {
  assert.throws(() => finishRelease({ directory, ...release }), /No packages/);
});

test("names are unique and hold no spaces, which GitHub would replace", () => {
  const names = PACKAGES.map(({ name }) => name);
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.every((name) => /^[A-Za-z0-9.-]+(?:x64|arm64)[A-Za-z0-9.-]*$/.test(name)));
});
