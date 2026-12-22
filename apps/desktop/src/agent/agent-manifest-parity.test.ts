import { createHash } from "node:crypto";
import {
  AGENT_CONTROL_TOOL_DEFINITIONS,
  AGENT_MANIFEST,
  AGENT_PROMPT_HASH,
  AGENT_PROMPT_VERSION,
  AGENT_TOOL_DEFINITIONS,
  AGENT_TOOL_DEFS_HASH,
  buildAgentSystemPrompt,
  canonicalAgentPromptJson,
  canonicalAgentToolDefsJson,
  FINISH_TOOL_NAME,
  PLAN_TOOL_NAME,
} from "@kloster/agent-core";
import { describe, expect, it } from "vitest";
import { AGENT_TOOLS } from "@/services/agent-tools";
import {
  MAX_PROVIDER_NATIVE_TOOL_CALLS,
  MAX_SUPPORTED_NATIVE_TOOL_CALLS,
} from "@/services/durable-runner";

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

describe("agent manifest parity", () => {
  it("uses the shared manifest as the only provider tool definitions", () => {
    expect(AGENT_TOOLS).toBe(AGENT_TOOL_DEFINITIONS);
    expect(AGENT_TOOLS.map((tool) => tool.name)).toEqual(
      AGENT_MANIFEST.tools.map((tool: { name: string }) => tool.name),
    );
    expect(AGENT_CONTROL_TOOL_DEFINITIONS.map((tool) => tool.name)).toEqual(
      AGENT_MANIFEST.controlTools.map((tool: { name: string }) => tool.name),
    );
    expect(PLAN_TOOL_NAME).toBe(AGENT_MANIFEST.planToolName);
    expect(FINISH_TOOL_NAME).toBe(AGENT_MANIFEST.finishToolName);

    for (const tool of [...AGENT_TOOL_DEFINITIONS, ...AGENT_CONTROL_TOOL_DEFINITIONS]) {
      expect(tool.name.length).toBeGreaterThan(0);
      expect(tool.description.length).toBeGreaterThan(0);
      expect(tool.parameters).toBeTypeOf("object");
    }
  });

  it("hashes full provider tool definitions including descriptions and parameter schemas", () => {
    expect(sha256(canonicalAgentToolDefsJson())).toBe(AGENT_TOOL_DEFS_HASH);
    expect(AGENT_TOOL_DEFS_HASH).toMatch(/^[0-9a-f]{64}$/);

    const payload = JSON.parse(canonicalAgentToolDefsJson()) as {
      manifestVersion: number;
      tools: Array<{ name: string; description: string; parameters: unknown }>;
    };
    expect(payload.manifestVersion).toBe(AGENT_MANIFEST.manifestVersion);
    expect(payload.tools).toHaveLength(
      AGENT_TOOL_DEFINITIONS.length + AGENT_CONTROL_TOOL_DEFINITIONS.length,
    );
    expect(
      payload.tools.every(
        (tool) =>
          tool.name.length > 0 && tool.description.length > 0 && tool.parameters !== undefined,
      ),
    ).toBe(true);
  });

  it("ties the durable prompt identity to the shared prompt template", () => {
    const promptHash = sha256(canonicalAgentPromptJson());

    expect(promptHash).toBe(AGENT_PROMPT_HASH);
    expect(AGENT_PROMPT_VERSION).toBe(`agent-prompt-v1:${promptHash.slice(0, 16)}`);
    expect(AGENT_MANIFEST.prompt.nativeInstructions.join("\n")).toContain("{{PLAN_TOOL_NAME}}");

    const nativePrompt = buildAgentSystemPrompt(
      [...AGENT_TOOL_DEFINITIONS, ...AGENT_CONTROL_TOOL_DEFINITIONS],
      "Project context sample",
      true,
    );
    const jsonPrompt = buildAgentSystemPrompt(AGENT_TOOL_DEFINITIONS, "", false);

    expect(nativePrompt).toContain(`call the "${PLAN_TOOL_NAME}" tool`);
    expect(nativePrompt).toContain(`call the "${FINISH_TOOL_NAME}" tool`);
    expect(nativePrompt).toContain("Project context sample");
    expect(nativePrompt).toContain(`- read_file: ${AGENT_TOOL_DEFINITIONS[1].description}`);
    expect(jsonPrompt).toContain("Respond with exactly one JSON object");
    expect(jsonPrompt).not.toContain("Project context:");
  });

  it("keeps durable read tool schemas aligned with the shared contract", () => {
    type Schema = {
      type?: string;
      properties?: Record<string, Record<string, unknown>>;
      required?: string[];
      additionalProperties?: boolean;
    };
    const tools = AGENT_MANIFEST.tools as unknown as Array<{
      name: string;
      description: string;
      parameters: Schema;
    }>;
    const byName = new Map(tools.map((tool) => [tool.name, tool]));

    const listFiles = byName.get("list_files")?.parameters;
    expect(listFiles).toMatchObject({
      type: "object",
      additionalProperties: false,
      properties: {
        path: { type: "string" },
        depth: { type: "integer", minimum: 1, maximum: 3 },
      },
    });
    expect(listFiles?.required).toBeUndefined();
    expect(Object.keys(listFiles?.properties ?? {}).sort()).toEqual(["depth", "path"]);

    const readFile = byName.get("read_file")?.parameters;
    expect(readFile).toMatchObject({
      type: "object",
      additionalProperties: false,
      properties: {
        path: { type: "string" },
        start_line: { type: "integer", minimum: 1 },
        line_count: { type: "integer", minimum: 1, maximum: 2000 },
      },
    });
    expect(readFile?.required).toEqual(["path"]);
    expect(Object.keys(readFile?.properties ?? {}).sort()).toEqual([
      "line_count",
      "path",
      "start_line",
    ]);

    const searchFiles = byName.get("search_files")?.parameters;
    expect(searchFiles).toMatchObject({
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", minLength: 1, maxLength: 100 },
        path: { type: "string" },
        glob: { type: "string", maxLength: 200 },
        case_sensitive: { type: "boolean" },
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
    });
    expect(searchFiles?.required).toEqual(["query"]);
    expect(Object.keys(searchFiles?.properties ?? {}).sort()).toEqual([
      "case_sensitive",
      "glob",
      "limit",
      "path",
      "query",
    ]);

    const projectInfo = byName.get("project_info")?.parameters;
    expect(projectInfo).toMatchObject({
      type: "object",
      additionalProperties: false,
      properties: {},
    });
    expect(projectInfo?.required).toBeUndefined();
    expect(Object.keys(projectInfo?.properties ?? {})).toHaveLength(0);
  });

  it("documents native tool-call overflow thresholds handled by Rust", () => {
    // Rust executes calls 1-8, records tool_call_overflow results for calls 9-32,
    // and rejects responses with more than 32 calls as invalid_model_response.
    expect(MAX_SUPPORTED_NATIVE_TOOL_CALLS).toBe(8);
    expect(MAX_PROVIDER_NATIVE_TOOL_CALLS).toBe(32);
    expect(MAX_PROVIDER_NATIVE_TOOL_CALLS).toBeGreaterThan(MAX_SUPPORTED_NATIVE_TOOL_CALLS);
  });
});
