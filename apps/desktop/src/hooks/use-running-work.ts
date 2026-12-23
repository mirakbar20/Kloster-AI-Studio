import { createContext, useContext } from "react";
import type { useAgentRunner } from "@/hooks/use-agent-runner";
import type { useCompletionStream } from "@/hooks/use-completion-stream";

export interface RunningWork {
  stream: ReturnType<typeof useCompletionStream>;
  agent: ReturnType<typeof useAgentRunner>;
}

export interface WorkPlace {
  chatId: string;
  projectId: string;
}

export const RunningWorkContext = createContext<RunningWork | null>(null);
export const WorkPlaceContext = createContext<WorkPlace | null>(null);

export function useRunningWork(): RunningWork {
  const work = useContext(RunningWorkContext);

  if (!work) {
    throw new Error("useRunningWork needs a RunningWorkProvider.");
  }

  return work;
}

/** The task that a model works on right now. There is one at most, and it changes rarely. */
export function useWorkPlace(): WorkPlace | null {
  return useContext(WorkPlaceContext);
}
