// Settings for two builds of the app that exist only for the update test: the current version, and a next
// one. Both know a key made for this run, and ask a server on this computer.
// Usage: prepare.mjs <public key file> <folder for old.json and new.json>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { projectVersion } from "../release.mjs";
import { UPDATE_SERVER } from "./server.mjs";

const [keyFile, folder] = process.argv.slice(2);
const version = projectVersion(fileURLToPath(new URL("../../..", import.meta.url)));
const [major, minor, patch] = version.split(/[.-]/).map(Number);
const next = `${major}.${minor}.${patch + 1}`;
const plugins = {
  updater: {
    pubkey: readFileSync(keyFile, "utf8").trim(),
    endpoints: [`${UPDATE_SERVER}/latest.json`],
    dangerousInsecureTransportProtocol: true,
  },
};

mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, "old.json"), JSON.stringify({ version, plugins }));
writeFileSync(
  join(folder, "new.json"),
  JSON.stringify({ version: next, bundle: { createUpdaterArtifacts: true }, plugins }),
);
console.log(`old=${version}\nnew=${next}`);
