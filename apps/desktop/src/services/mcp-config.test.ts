import { describe, expect, it } from "vitest";
import { parseMcpConfig } from "@/services/mcp-config";

describe("parseMcpConfig", () => {
  it("reads programs and addresses from the form other apps use", () => {
    const text = JSON.stringify({
      mcpServers: {
        "@scope/github": {
          command: "npx",
          args: ["-y", "server"],
          env: { GITHUB_TOKEN: "secret", EMPTY: "" },
        },
        docs: {
          type: "http",
          url: "https://a.example/mcp",
          headers: { Authorization: "Bearer x" },
        },
      },
    });

    expect(parseMcpConfig(text)).toEqual([
      {
        name: "scope-github",
        command: "npx",
        arguments: ["-y", "server"],
        url: "",
        secrets: [{ name: "GITHUB_TOKEN", value: "secret" }],
      },
      {
        name: "docs",
        command: "",
        arguments: [],
        url: "https://a.example/mcp",
        secrets: [{ name: "Authorization", value: "Bearer x" }],
      },
    ]);
  });

  it("reads the VS Code form and a bare list", () => {
    expect(parseMcpConfig('{"servers":{"a":{"command":"node"}}}')?.[0].command).toBe("node");
    expect(parseMcpConfig('{"a":{"command":"node"}}')?.[0].name).toBe("a");
  });

  it.each(["", "text", "[]", "{}", '{"mcpServers":{}}', '{"a":1}', '{"a":{"args":[]}}'])(
    "refuses %s",
    (text) => {
      expect(parseMcpConfig(text)).toBeNull();
    },
  );
});
