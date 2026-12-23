export const CONTEXT_LIMITS = {
  maxMessages: 400,
  maxSystemChars: 32_000,
  maxToolsChars: 32_000,
  maxMessagesChars: 200_000,
  maxSingleMessageChars: 100_000,
  maxEnvelopeChars: 264_000,
  minDurableChars: 8_000,
  maxDurableChars: 200_000,
  defaultDurableChars: 120_000,
} as const;

export interface ContextBudgetToolCall {
  id: string;
  name: string;
  arguments?: unknown;
}

export interface ContextBudgetMessage {
  role: string;
  content: string;
  toolCalls?: readonly ContextBudgetToolCall[];
  toolCallId?: string | null;
  toolName?: string | null;
}

export interface ContextEnvelopeInput {
  systemInstructions?: string | null;
  tools?: readonly unknown[] | null;
  messages: readonly ContextBudgetMessage[];
}

export interface ContextEnvelopeReport {
  unit: "char";
  totalChars: number;
  systemChars: number;
  toolsChars: number;
  messagesChars: number;
  toolCallArgsChars: number;
  messageCount: number;
  limitChars: number;
  withinBudget: boolean;
}

export class ContextBudgetError extends Error {
  readonly code: string;
  readonly report?: ContextEnvelopeReport;

  constructor(code: string, message: string, report?: ContextEnvelopeReport) {
    super(message);
    this.name = "ContextBudgetError";
    this.code = code;
    this.report = report;
  }
}

export function countUnicodeChars(value: string): number {
  return Array.from(value).length;
}

function compareCodePoints(left: string, right: string): number {
  const a = Array.from(left);
  const b = Array.from(right);
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (a[index].codePointAt(0) ?? 0) - (b[index].codePointAt(0) ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return a.length - b.length;
}

function canonicalString(value: string): string {
  let output = '"';
  for (const character of value) {
    if (character === '"') {
      output += '\\"';
    } else if (character === "\\") {
      output += "\\\\";
    } else if (character === "\b") {
      output += "\\b";
    } else if (character === "\f") {
      output += "\\f";
    } else if (character === "\n") {
      output += "\\n";
    } else if (character === "\r") {
      output += "\\r";
    } else if (character === "\t") {
      output += "\\t";
    } else {
      const code = character.codePointAt(0) ?? 0;
      if (code <= 0x1f) {
        output += `\\u${code.toString(16).padStart(4, "0")}`;
      } else {
        output += character;
      }
    }
  }
  return `${output}"`;
}

export function canonicalJson(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (typeof value === "string") {
    return canonicalString(value);
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || !Number.isSafeInteger(value)) {
      throw new ContextBudgetError(
        "unsupported_canonical_number",
        "Context accounting supports only finite safe integer JSON numbers.",
      );
    }
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item === undefined ? null : item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort(compareCodePoints);
    return `{${keys
      .map((key) => `${canonicalString(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  throw new ContextBudgetError(
    "unsupported_canonical_value",
    "Context accounting supports only JSON values.",
  );
}

function normalizeMessage(message: ContextBudgetMessage): Record<string, unknown> {
  const object: Record<string, unknown> = {
    role: message.role.toLowerCase(),
    content: message.content,
  };
  if (message.toolCalls && message.toolCalls.length > 0) {
    object.toolCalls = message.toolCalls.map((call) => ({
      id: call.id,
      name: call.name,
      arguments: call.arguments ?? {},
    }));
  }
  if (typeof message.toolCallId === "string") {
    object.toolCallId = message.toolCallId;
  }
  if (typeof message.toolName === "string") {
    object.toolName = message.toolName;
  }
  return object;
}

export function measureContextEnvelope(
  input: ContextEnvelopeInput,
  limitChars: number | null = null,
): ContextEnvelopeReport {
  const system = (input.systemInstructions ?? "").trim();
  const systemChars = countUnicodeChars(system);
  const toolsChars = countUnicodeChars(canonicalJson(input.tools ?? []));
  let messagesChars = 0;
  let toolCallArgsChars = 0;

  for (const message of input.messages) {
    const normalized = normalizeMessage(message);
    messagesChars += countUnicodeChars(canonicalJson(normalized));
    for (const call of message.toolCalls ?? []) {
      toolCallArgsChars += countUnicodeChars(canonicalJson(call.arguments ?? {}));
    }
  }

  const totalChars = systemChars + toolsChars + messagesChars;
  const effectiveLimit = limitChars ?? CONTEXT_LIMITS.maxEnvelopeChars;
  return {
    unit: "char",
    totalChars,
    systemChars,
    toolsChars,
    messagesChars,
    toolCallArgsChars,
    messageCount: input.messages.length,
    limitChars: effectiveLimit,
    withinBudget: totalChars <= effectiveLimit,
  };
}

function envelopeViolation(
  input: ContextEnvelopeInput,
  report: ContextEnvelopeReport,
): string | null {
  if (report.systemChars > CONTEXT_LIMITS.maxSystemChars) {
    return `System instructions exceed ${CONTEXT_LIMITS.maxSystemChars} characters.`;
  }
  if (report.toolsChars > CONTEXT_LIMITS.maxToolsChars) {
    return `Tool definitions exceed ${CONTEXT_LIMITS.maxToolsChars} characters.`;
  }
  for (const message of input.messages) {
    if (countUnicodeChars(message.content) > CONTEXT_LIMITS.maxSingleMessageChars) {
      return `A single message exceeds ${CONTEXT_LIMITS.maxSingleMessageChars} characters.`;
    }
  }
  if (report.messageCount > CONTEXT_LIMITS.maxMessages) {
    return `The context has more than ${CONTEXT_LIMITS.maxMessages} messages.`;
  }
  if (report.messagesChars > CONTEXT_LIMITS.maxMessagesChars) {
    return `The messages section exceeds ${CONTEXT_LIMITS.maxMessagesChars} characters.`;
  }
  if (report.totalChars > CONTEXT_LIMITS.maxEnvelopeChars) {
    return `The context envelope exceeds ${CONTEXT_LIMITS.maxEnvelopeChars} characters.`;
  }
  if (!report.withinBudget) {
    return `The context envelope is ${report.totalChars} characters and exceeds the ${report.limitChars} character budget.`;
  }
  return null;
}

export function validateContextEnvelope(
  input: ContextEnvelopeInput,
  limitChars: number | null = null,
): ContextEnvelopeReport {
  const report = measureContextEnvelope(input, limitChars);
  const violation = envelopeViolation(input, report);
  if (violation) {
    throw new ContextBudgetError("context_budget_exceeded", violation, report);
  }
  return report;
}

export interface DurableCompactionInput extends ContextEnvelopeInput {
  maxContextChars: number;
}

export type DurableCompactionResult =
  | {
      ok: true;
      messages: ContextBudgetMessage[];
      report: ContextEnvelopeReport;
      droppedMessages: number;
    }
  | {
      ok: false;
      errorCode: "context_budget_exceeded";
      message: string;
      report: ContextEnvelopeReport;
      droppedMessages: number;
    };

function tailToolBatch(messages: readonly ContextBudgetMessage[]): {
  complete: boolean;
  start: number;
  end: number;
} | null {
  if (messages.length === 0) {
    return null;
  }
  const lastIndex = messages.length - 1;
  const last = messages[lastIndex];

  if (last.role === "assistant" && (last.toolCalls?.length ?? 0) > 0) {
    return { complete: false, start: lastIndex, end: lastIndex };
  }
  if (last.role !== "tool") {
    return null;
  }

  let start = lastIndex;
  while (start > 0 && messages[start].role === "tool") {
    start -= 1;
  }
  const assistant = messages[start];
  if (assistant.role !== "assistant" || (assistant.toolCalls?.length ?? 0) === 0) {
    return { complete: false, start: start + 1, end: lastIndex };
  }
  const expected = new Set((assistant.toolCalls ?? []).map((call) => call.id));
  const seen = new Set<string>();
  for (let cursor = start + 1; cursor <= lastIndex; cursor += 1) {
    const id = messages[cursor].toolCallId ?? "";
    if (!expected.has(id) || seen.has(id)) {
      return { complete: false, start, end: lastIndex };
    }
    seen.add(id);
  }
  return {
    complete: seen.size === expected.size,
    start,
    end: lastIndex,
  };
}

export function compactDurableMessages(input: DurableCompactionInput): DurableCompactionResult {
  const max = input.maxContextChars;
  const messages = [...input.messages];
  const pinned = new Set<number>();

  if (messages.length > 0) {
    pinned.add(0);
    const batch = tailToolBatch(messages);
    if (batch) {
      if (!batch.complete) {
        const report = measureContextEnvelope({ ...input, messages }, max);
        return {
          ok: false,
          errorCode: "context_budget_exceeded",
          message: "The latest assistant tool-call batch is incomplete or has mismatched results.",
          report,
          droppedMessages: 0,
        };
      }
      for (let index = batch.start; index <= batch.end; index += 1) {
        pinned.add(index);
      }
    } else {
      const lastIndex = messages.length - 1;
      pinned.add(lastIndex);
      if (
        lastIndex - 1 >= 1 &&
        messages[lastIndex - 1].role !== "tool" &&
        (messages[lastIndex].role === "assistant" || messages[lastIndex].role === "user") &&
        (messages[lastIndex - 1].role === "user" || messages[lastIndex - 1].role === "assistant")
      ) {
        pinned.add(lastIndex - 1);
      }
    }
  }

  interface Group {
    indices: number[];
    pinned: boolean;
  }

  const groups: Group[] = [];
  let index = 1;
  while (index < messages.length) {
    const start = index;
    const message = messages[index];
    if (message.role === "assistant" && (message.toolCalls?.length ?? 0) > 0) {
      index += 1;
      while (index < messages.length && messages[index].role === "tool") {
        index += 1;
      }
      const indices: number[] = [];
      for (let cursor = start; cursor < index; cursor += 1) {
        indices.push(cursor);
      }
      groups.push({
        indices,
        pinned: indices.some((item) => pinned.has(item)),
      });
    } else {
      groups.push({ indices: [index], pinned: pinned.has(index) });
      index += 1;
    }
  }

  const removed = new Set<number>();
  let droppedMessages = 0;
  let report = measureContextEnvelope({ ...input, messages }, max);
  let violation = envelopeViolation({ ...input, messages }, report);
  while (violation) {
    const candidate = groups.find((group) => !group.pinned);
    if (!candidate) {
      return {
        ok: false,
        errorCode: "context_budget_exceeded",
        message: violation,
        report,
        droppedMessages,
      };
    }
    groups.splice(groups.indexOf(candidate), 1);
    for (const item of candidate.indices) {
      removed.add(item);
    }
    droppedMessages += candidate.indices.length;
    const kept = messages.filter((_, messageIndex) => !removed.has(messageIndex));
    report = measureContextEnvelope({ ...input, messages: kept }, max);
    violation = envelopeViolation({ ...input, messages: kept }, report);
  }

  return {
    ok: true,
    messages: messages.filter((_, messageIndex) => !removed.has(messageIndex)),
    report,
    droppedMessages,
  };
}
