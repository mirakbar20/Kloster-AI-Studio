import type { McpServerInput } from "@/services/extensions";

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Names in other apps may hold signs that Kloster does not take, such as `@scope/name`. */
function serverName(name: string): string {
  return name
    .replace(/[^\p{L}\p{N} ._-]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

/**
 * Reads the JSON that the instructions of MCP servers show for other apps: `mcpServers`, or
 * `servers` in VS Code. Returns null when it holds no server.
 */
export function parseMcpConfig(text: string): McpServerInput[] | null {
  let root: Record<string, unknown> | null;

  try {
    root = record(JSON.parse(text));
  } catch {
    return null;
  }

  const servers = record(root?.mcpServers) ?? record(root?.servers) ?? root;
  const inputs: McpServerInput[] = [];

  for (const [name, value] of Object.entries(servers ?? {})) {
    const server = record(value);
    const command = typeof server?.command === "string" ? server.command : "";
    const url = [server?.url, server?.serverUrl].find((item) => typeof item === "string") ?? "";

    if (!server || (!command && !url)) {
      return null;
    }

    const secrets = record(command ? server.env : server.headers) ?? {};
    inputs.push({
      name: serverName(name),
      command,
      arguments: command && Array.isArray(server.args) ? server.args.map(String) : [],
      url: command ? "" : String(url),
      secrets: Object.entries(secrets)
        .map(([secret, content]) => ({ name: secret, value: String(content ?? "") }))
        .filter((secret) => secret.value !== ""),
    });
  }

  return inputs.length > 0 ? inputs : null;
}
