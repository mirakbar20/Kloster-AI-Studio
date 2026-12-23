import { useMemo, type ReactNode } from "react";
import { useAgentRunner } from "@/hooks/use-agent-runner";
import { useCompletionStream } from "@/hooks/use-completion-stream";
import { RunningWorkContext, WorkPlaceContext } from "@/hooks/use-running-work";

/**
 * Keeps the running answer or task above the views, so that it goes on while the person looks at
 * another task or at the settings. Only a stop button or closing the app ends it.
 */
export function RunningWorkProvider({ children }: { children: ReactNode }) {
  const stream = useCompletionStream();
  const agent = useAgentRunner();
  const { chatId, projectId } = agent.place ?? stream.streaming ?? {};
  const place = useMemo(
    () => (chatId && projectId ? { chatId, projectId } : null),
    [chatId, projectId],
  );

  return (
    <WorkPlaceContext value={place}>
      <RunningWorkContext value={{ stream, agent }}>{children}</RunningWorkContext>
    </WorkPlaceContext>
  );
}
