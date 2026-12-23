// Used by .github/workflows/installers.yml:
//   node scripts/release/cli.mjs version [--tag v1.2.3]
//   node scripts/release/cli.mjs collect --target windows-x64 --bundle <dir> --out <dir>
//   node scripts/release/cli.mjs finish --dir <dir> --repository owner/name --notes <file>
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkTag, collectPackages, finishRelease, projectVersion } from "./release.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(
    ["tag", "target", "bundle", "out", "dir", "repository", "notes"].map((name) => [
      name,
      { type: "string" },
    ]),
  ),
});

function required(name) {
  const value = values[name];

  if (!value) {
    throw new Error(`--${name} is missing.`);
  }

  return value;
}

const commands = {
  version() {
    const version = projectVersion(root);

    if (values.tag) {
      checkTag(values.tag, version);
    }

    return version;
  },
  collect: () =>
    collectPackages({
      target: required("target"),
      bundle: required("bundle"),
      out: required("out"),
    }).join("\n"),
  finish: () =>
    finishRelease({
      directory: required("dir"),
      version: projectVersion(root),
      repository: required("repository"),
      notes: readFileSync(required("notes"), "utf8"),
      date: new Date(),
    }).join("\n"),
};

try {
  const command = commands[positionals[0]];

  if (!command) {
    throw new Error(`Unknown command. Known: ${Object.keys(commands).join(", ")}.`);
  }

  console.log(command());
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
