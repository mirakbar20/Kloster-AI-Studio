import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PACKAGES, TARGETS } from "./packages.mjs";

const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/** The version that every file of the project agrees on. */
export function projectVersion(root) {
  const json = (path) => JSON.parse(readFileSync(join(root, path), "utf8")).version;
  const cargo = readFileSync(join(root, "apps/desktop/src-tauri/Cargo.toml"), "utf8");
  const versions = {
    "package.json": json("package.json"),
    "apps/desktop/package.json": json("apps/desktop/package.json"),
    "apps/desktop/src-tauri/tauri.conf.json": json("apps/desktop/src-tauri/tauri.conf.json"),
    "apps/desktop/src-tauri/Cargo.toml": /^version = "([^"]+)"/m.exec(cargo)?.[1],
  };
  const [version, ...others] = new Set(Object.values(versions));

  if (others.length > 0 || !VERSION.test(version ?? "")) {
    const list = Object.entries(versions).map(([path, found]) => `  ${path}: ${found}`);
    throw new Error(`The project files name different versions:\n${list.join("\n")}`);
  }

  return version;
}

export function checkTag(tag, version) {
  if (tag !== `v${version}`) {
    throw new Error(`The tag is ${tag}, but the project files say ${version}. Expected v${version}.`);
  }
}

/** Copies what the build made for one system under the names of the release. */
export function collectPackages({ target, bundle, out }) {
  if (!TARGETS.includes(target)) {
    throw new Error(`Unknown target ${target}. Known: ${TARGETS.join(", ")}.`);
  }

  mkdirSync(out, { recursive: true });
  const collected = [];

  for (const { folder, ending, name, onlyWithUpdates } of PACKAGES.filter(
    (entry) => entry.target === target,
  )) {
    const directory = join(bundle, folder);
    const found = existsSync(directory)
      ? readdirSync(directory).filter((file) => file.endsWith(ending))
      : [];

    if (found.length === 0 && onlyWithUpdates) {
      continue;
    }

    if (found.length !== 1) {
      throw new Error(`Expected one *${ending} in ${directory}, found ${found.length}.`);
    }

    const source = join(directory, found[0]);
    copyFileSync(source, join(out, name));
    collected.push(name);

    if (existsSync(`${source}.sig`)) {
      copyFileSync(`${source}.sig`, join(out, `${name}.sig`));
      collected.push(`${name}.sig`);
    }
  }

  return collected;
}

/**
 * The file that the app reads to learn about a new version. It names only packages that are signed
 * with the update key, and it is null when there are none.
 */
export function updateManifest({ directory, version, repository, notes, date }) {
  const platforms = {};

  for (const { name, updater } of PACKAGES) {
    if (!updater || !existsSync(join(directory, name))) {
      continue;
    }

    const signature = join(directory, `${name}.sig`);

    if (existsSync(signature)) {
      platforms[updater] = {
        signature: readFileSync(signature, "utf8").trim(),
        url: `https://github.com/${repository}/releases/download/v${version}/${name}`,
      };
    }
  }

  return Object.keys(platforms).length > 0
    ? { version, notes: notes.trim(), pub_date: date.toISOString(), platforms }
    : null;
}

/** Adds SHA256SUMS and, when updates are signed, latest.json. Returns the files to upload. */
export function finishRelease({ directory, version, repository, notes, date }) {
  const packages = PACKAGES.map(({ name }) => name).filter((name) =>
    existsSync(join(directory, name)),
  );

  if (packages.length === 0) {
    throw new Error(`No packages in ${directory}.`);
  }

  const sums = packages.map((name) => {
    const hash = createHash("sha256").update(readFileSync(join(directory, name))).digest("hex");
    return `${hash}  ${name}\n`;
  });
  writeFileSync(join(directory, "SHA256SUMS"), sums.join(""));

  const manifest = updateManifest({ directory, version, repository, notes, date });

  if (manifest) {
    writeFileSync(join(directory, "latest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  }

  return [...packages, "SHA256SUMS", ...(manifest ? ["latest.json"] : [])];
}
