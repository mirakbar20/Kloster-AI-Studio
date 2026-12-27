import type { ModelInfo } from "@kloster/ai-protocol";
import { describe, expect, it } from "vitest";
import { suggestModel } from "@/components/models/suggest-model";

function model(id: string): ModelInfo {
  return {
    id,
    displayName: id,
    contextWindow: null,
    maxOutputTokens: null,
    supportsStreaming: null,
    chatCapable: null,
  };
}

describe("suggestModel", () => {
  it("suggests the newest general model that the service reported", () => {
    expect(
      suggestModel("anthropic", [
        model("claude-haiku-9-1"),
        model("claude-sonnet-8-20260101"),
        model("claude-sonnet-8-5-20260601"),
        model("claude-opus-9"),
      ])?.id,
    ).toBe("claude-sonnet-8-5-20260601");
    expect(
      suggestModel("openai", [
        model("gpt-7-audio"),
        model("gpt-7.1-mini"),
        model("gpt-6.9"),
        model("gpt-7"),
        model("text-embedding-9"),
      ])?.id,
    ).toBe("gpt-7");
    expect(
      suggestModel("google", [
        model("gemini-8-pro"),
        model("gemini-9-pro-preview"),
        model("gemini-9-flash-lite"),
        model("gemini-8-flash"),
        model("gemini-7-flash"),
      ])?.id,
    ).toBe("gemini-8-flash");
  });

  it("never suggests a paid model of OpenRouter", () => {
    const paid = [model("anthropic/claude-sonnet-8.5"), model("openrouter/auto")];

    expect(suggestModel("openrouter", [...paid, model("openrouter/free")])?.id).toBe(
      "openrouter/free",
    );
    expect(suggestModel("openrouter", paid)).toBeNull();
  });

  it("takes the only model of a server and otherwise leaves the choice to the user", () => {
    expect(suggestModel("openai-compatible", [model("my-model")])?.id).toBe("my-model");
    expect(suggestModel("openai-compatible", [model("a"), model("b")])).toBeNull();
    expect(suggestModel("openai", [model("text-embedding-9"), model("sora-3")])).toBeNull();
    expect(suggestModel("anthropic", [])).toBeNull();
  });
});
