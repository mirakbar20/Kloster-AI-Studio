import { Channel } from "@tauri-apps/api/core";
import { invokeDesktop } from "@/services/tauri";
import type { CommandRunDetail, CommandRunSummary, CommandStreamEvent } from "@/types/command";

export interface ProposeCommandInput {
  projectId: string;
  chatId?: string | null;
  agentRunId?: string | null;
  program: string;
  arguments: string[];
  cwdRelative?: string;
  reason?: string;
  timeoutSeconds?: number;
}

export async function proposeCommand(input: ProposeCommandInput): Promise<CommandRunDetail> {
  return invokeDesktop<CommandRunDetail>("propose_terminal_command", {
    projectId: input.projectId,
    chatId: input.chatId ?? null,
    agentRunId: input.agentRunId ?? null,
    program: input.program,
    arguments: input.arguments,
    cwdRelative: input.cwdRelative ?? "",
    reason: input.reason ?? null,
    timeoutSeconds: input.timeoutSeconds ?? 120,
  });
}

export async function listCommands(projectId: string): Promise<CommandRunSummary[]> {
  return invokeDesktop<CommandRunSummary[]>("list_terminal_commands", { projectId });
}

export async function getCommand(id: string): Promise<CommandRunDetail> {
  return invokeDesktop<CommandRunDetail>("get_terminal_command", { id });
}

export async function approveCommand(
  id: string,
  onEvent?: (event: CommandStreamEvent) => void,
): Promise<CommandRunDetail> {
  if (!onEvent) {
    return invokeDesktop<CommandRunDetail>("approve_terminal_command", { id });
  }

  const channel = new Channel<CommandStreamEvent>();
  channel.onmessage = onEvent;

  return invokeDesktop<CommandRunDetail>("approve_terminal_command", {
    id,
    onEvent: channel,
  });
}

export async function cancelCommand(id: string): Promise<boolean> {
  return invokeDesktop<boolean>("cancel_terminal_command", { id });
}

export async function rejectCommand(id: string): Promise<CommandRunSummary> {
  return invokeDesktop<CommandRunSummary>("reject_terminal_command", { id });
}
