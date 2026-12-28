import { beforeEach, expect, it, vi } from "vitest";
import { fitMessages, memoryFor, readModelMemory } from "@/services/model-memory";

const listProviderModels = vi.hoisted(() => vi.fn());
vi.mock("@/services/ai", () => ({ listProviderModels }));

beforeEach(() => {
  listProviderModels.mockReset();
});

it("keeps the usual limits when the service names no memory size", () => {
  expect(memoryFor(null)).toEqual({ contextChars: 120_000, answerTokens: 32_000 });
  expect(memoryFor(0)).toEqual(memoryFor(null));
});

it("leaves room for the answer and never sends more than a small model can hold", () => {
  expect(memoryFor(32_768)).toEqual({ contextChars: 61_440, answerTokens: 8_192 });
  expect(memoryFor(4_096)).toEqual({ contextChars: 24_000, answerTokens: 1_024 });
  expect(memoryFor(1_000_000)).toEqual({ contextChars: 200_000, answerTokens: 32_000 });
});

it("reads the size of the chosen model and goes on without a list", async () => {
  listProviderModels.mockResolvedValue({ models: [{ id: "small", contextWindow: 32_768 }] });
  expect(await readModelMemory("ollama", "small")).toEqual(memoryFor(32_768));
  expect(await readModelMemory("ollama", "other")).toEqual(memoryFor(null));
  listProviderModels.mockRejectedValue(new Error("offline"));
  expect(await readModelMemory("ollama", "small")).toEqual(memoryFor(null));
});

it("drops the oldest messages first and starts with one of the person", () => {
  const talk = [
    { role: "user" as const, content: "a".repeat(50) },
    { role: "assistant" as const, content: "b".repeat(50) },
    { role: "user" as const, content: "c".repeat(50) },
    { role: "assistant" as const, content: "d".repeat(50) },
    { role: "user" as const, content: "e".repeat(50) },
  ];
  expect(fitMessages(talk, 1_000)).toEqual(talk);
  expect(fitMessages(talk, 200)).toEqual(talk.slice(2));
  expect(fitMessages(talk, 10)).toEqual(talk.slice(4));
  expect(fitMessages([], 10)).toEqual([]);
});
