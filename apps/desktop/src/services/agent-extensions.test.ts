import { describe, expect, it } from "vitest";
import { describeExtensions } from "@/services/agent-extensions";
import type { McpServer, Skill } from "@/services/extensions";

const server: McpServer = {
  id: "1",
  name: "github",
  command: "npx",
  arguments: [],
  url: "",
  secretNames: [],
  enabled: true,
  tools: [
    {
      name: "search_issues",
      description: "Finds\nissues",
      inputSchema: { type: "object", properties: { query: { type: "string" } } },
    },
  ],
  checkedAt: 1,
};
const skill: Skill = {
  id: "2",
  name: "code-review",
  description: "Use it to review code",
  enabled: true,
  files: [],
  updatedAt: 1,
};

describe("describeExtensions", () => {
  it("offers only pages of the web while nothing is turned on", () => {
    const { tools, prompt } = describeExtensions(
      [
        { ...server, enabled: false },
        { ...server, tools: [] },
      ],
      [{ ...skill, enabled: false }],
    );
    expect(tools.map((tool) => tool.name)).toEqual(["read_web_page"]);
    expect(prompt).toBe("");
  });

  it("offers the tools that belong to what is turned on", () => {
    const servers = describeExtensions([server], []);
    expect(servers.tools.map((tool) => tool.name)).toEqual([
      "call_mcp_tool",
      "describe_mcp_tool",
      "read_web_page",
    ]);
    expect(servers.prompt).toContain('  - search_issues: Finds issues Arguments: {"type":"object"');

    const skills = describeExtensions([], [skill]);
    expect(skills.tools.map((tool) => tool.name)).toEqual(["read_skill", "read_web_page"]);
    expect(skills.prompt).toContain("- code-review: Use it to review code");
    expect(skills.prompt).toContain("third parties");
  });

  it("shortens long lists to names and keeps the prompt within its limit", () => {
    const tools = Array.from({ length: 150 }, (_, index) => ({
      name: `tool_${index}`,
      description: "x".repeat(4_000),
      inputSchema: {},
    }));
    const skills = Array.from({ length: 200 }, (_, index) => ({
      ...skill,
      name: `skill-${index}`,
      description: "y".repeat(1_000),
    }));
    const { prompt } = describeExtensions([{ ...server, tools }], skills);

    expect(prompt).toContain("tool_149");
    expect(prompt).not.toContain("xxxx");
    expect(prompt.length).toBeLessThan(12_500);
  });
});
