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
export const WorkPlacesContext = createContext<WorkPlace[]>([]);

export function useRunningWork(): RunningWork {
  const work = useContext(RunningWorkContext);

  if (!work) {
    throw new Error("useRunningWork needs a RunningWorkProvider.");
  }

  return work;
}

/** The tasks that models work on right now, one at most in each chat. The list changes rarely. */
export function useWorkPlaces(): WorkPlace[] {
  return useContext(WorkPlacesContext);
}
