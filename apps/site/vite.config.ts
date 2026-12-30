import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";
import { folderIn } from "./src/languages";

/** Renders pages on request, so `pnpm dev` shows the same HTML that the build writes. */
function renderPages(): Plugin {
  return {
    name: "kloster-site-pages",
    configureServer(server) {
      return () => {
        server.middlewares.use((request, response, next) => {
          const { pathname } = new URL(request.originalUrl ?? "/", "http://localhost");

          void server
            .ssrLoadModule("/src/render.tsx")
            .then(async ({ renderPath }) => {
              const page = renderPath(pathname, { script: "/src/client.ts", styles: [] });
              response.statusCode = page.found ? 200 : 404;
              response.setHeader("Content-Type", page.contentType);
              response.end(
                page.contentType.startsWith("text/html")
                  ? await server.transformIndexHtml(pathname, page.content)
                  : page.content,
              );
            })
            .catch((error: unknown) => {
              server.ssrFixStacktrace(error as Error);
              next(error);
            });
        });
      };
    },
  };
}

/** Shows 404.html for unknown addresses, as static hosts do. */
function previewNotFound(): Plugin {
  return {
    name: "kloster-site-not-found",
    configurePreviewServer(server) {
      const output = fileURLToPath(new URL(server.config.build.outDir, import.meta.url));

      return () => {
        server.middlewares.use((request, response, next) => {
          const { pathname } = new URL(request.url ?? "/", "http://localhost");

          if (existsSync(join(output, pathname))) {
            next();
            return;
          }

          response.statusCode = 404;
          response.setHeader("Content-Type", "text/html; charset=utf-8");
          response.end(readFileSync(join(output, folderIn(pathname.slice(1)), "404.html")));
        });
      };
    },
  };
}

export default defineConfig({
  appType: "mpa",
  plugins: [renderPages(), previewNotFound()],
  server: {
    port: 4321,
    strictPort: true,
    fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] },
  },
  preview: { port: 4321, strictPort: true },
  build: {
    manifest: true,
    rollupOptions: { input: "src/client.ts" },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    // Some tests render the whole site in eleven languages.
    testTimeout: 30_000,
  },
});
