// Offers a new version on this computer, the way a GitHub release does.
// Usage: server.mjs <folder with the packages> <version>
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { updateManifest } from "../release.mjs";

const PORT = 8123;
export const UPDATE_SERVER = `http://127.0.0.1:${PORT}`;

function serve(directory, version) {
  const manifest = updateManifest({
    directory,
    version,
    repository: "test/test",
    notes: "A version for the update test.",
    date: new Date(),
  });

  if (!manifest) {
    throw new Error(`No signed packages in ${directory}.`);
  }

  for (const platform of Object.values(manifest.platforms)) {
    platform.url = `${UPDATE_SERVER}/${basename(platform.url)}`;
  }

  createServer((request, response) => {
    const name = basename(request.url ?? "");
    const file = join(directory, name);
    console.log(request.method, name);

    if (name === "latest.json") {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify(manifest));
    } else if (existsSync(file)) {
      response.setHeader("content-length", statSync(file).size);
      createReadStream(file).pipe(response);
    } else {
      response.statusCode = 404;
      response.end();
    }
  }).listen(PORT, "127.0.0.1", () => {
    console.log(`Version ${version} is offered for ${Object.keys(manifest.platforms).join(", ")}.`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  serve(process.argv[2], process.argv[3]);
}
