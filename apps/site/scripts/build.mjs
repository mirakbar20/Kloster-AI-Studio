import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const { values } = parseArgs({
  options: {
    launch: { type: "boolean", default: false },
    // The browser tests build a second site with their own values.
    config: { type: "string", default: "site.config.json" },
    out: { type: "string", default: "dist" },
  },
});
const { launch, out } = values;
const dist = join(root, out);
const server = join(root, `${out}-ssr`);

process.chdir(root);
const site = JSON.parse(await readFile(values.config, "utf8"));

await build({ logLevel: "warn", build: { outDir: out } });
await build({
  logLevel: "warn",
  build: {
    ssr: true,
    manifest: false,
    outDir: `${out}-ssr`,
    copyPublicDir: false,
    rollupOptions: { input: "src/render.tsx" },
  },
});

const { missingBeforeLaunch, renderSite } = await import(
  pathToFileURL(join(server, "render.js")).href
);
const manifest = JSON.parse(await readFile(join(dist, ".vite/manifest.json"), "utf8"));
const client = manifest["src/client.ts"];
const files = renderSite(
  {
    script: `/${client.file}`,
    styles: (client.css ?? []).map((file) => `/${file}`),
  },
  site,
);

for (const { path, content } of files) {
  const target = join(dist, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

await rm(server, { recursive: true });
await rm(join(dist, ".vite"), { recursive: true });

const missing = missingBeforeLaunch(site);
console.log(`Wrote ${files.length} files to apps/site/${out}.`);

if (missing.length > 0) {
  console.log("\nNot ready to launch. Search engines are asked not to index this build.");
  console.log(missing.map((item) => `  - ${item}`).join("\n"));
  process.exitCode = launch ? 1 : 0;
}
