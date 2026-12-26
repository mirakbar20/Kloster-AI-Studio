import type { ModelInfo } from "@kloster/ai-protocol";
import { describe, expect, it } from "vitest";
import { groupModels } from "@/components/models/group-models";

function model(id: string, displayName: string): ModelInfo {
  return {
    id,
    displayName,
    contextWindow: null,
    maxOutputTokens: null,
    supportsStreaming: null,
    chatCapable: null,
  };
}

const many = Array.from({ length: 60 }, (_, index) => model(`b/${index}`, `Beta: Model ${index}`));

describe("groupModels", () => {
  it("leaves a short list and a long list of one company as they are", () => {
    expect(groupModels(many)).toBeNull();
    expect(groupModels([...many, model("b/60", "Beta: Model 60")])).toBeNull();
  });

  it("puts free models first, then companies by name, then the rest", () => {
    const groups = groupModels([
      ...many,
      model("nameless/one", "One"),
      model("a/writer", "Alpha: Writer: Large"),
      model("a/writer:free", "Alpha: Writer (free)"),
      model("openrouter/auto", "Auto Router"),
      model("openrouter/free", "Free Models Router"),
    ]);

    expect(groups?.map(({ id }) => id)).toEqual([
      "free",
      "maker:Alpha",
      "maker:Beta",
      "maker:OpenRouter",
      "other",
    ]);
    expect(groups?.[0].models.map(({ label }) => label)).toEqual([
      "Alpha: Writer (free)",
      "Free Models Router",
    ]);
    expect(groups?.[1].models[0].label).toBe("Writer: Large");
  });
});
