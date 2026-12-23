import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const server = join(root, "dist-ssr");
const launch = process.argv.includes("--launch");

process.chdir(root);
await build({ logLevel: "warn" });
await build({
  logLevel: "warn",
  build: {
    ssr: true,
    manifest: false,
    outDir: "dist-ssr",
    copyPublicDir: false,
    rollupOptions: { input: "src/render.tsx" },
  },
});

const { missingBeforeLaunch, renderSite } = await import(
  pathToFileURL(join(server, "render.js")).href
);
const manifest = JSON.parse(await readFile(join(dist, ".vite/manifest.json"), "utf8"));
const client = manifest["src/client.ts"];
const files = renderSite({
  script: `/${client.file}`,
  styles: (client.css ?? []).map((file) => `/${file}`),
});

for (const { path, content } of files) {
  const target = join(dist, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

await rm(server, { recursive: true });
await rm(join(dist, ".vite"), { recursive: true });

const missing = missingBeforeLaunch();
console.log(`Wrote ${files.length} files to apps/site/dist.`);

if (missing.length > 0) {
  console.log("\nNot ready to launch. Search engines are asked not to index this build.");
  console.log(missing.map((item) => `  - ${item}`).join("\n"));
  process.exitCode = launch ? 1 : 0;
}
