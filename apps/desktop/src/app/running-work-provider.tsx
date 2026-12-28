import { useMemo, type ReactNode } from "react";
import { useAgentRunner } from "@/hooks/use-agent-runner";
import { useCompletionStream } from "@/hooks/use-completion-stream";
import { RunningWorkContext, WorkPlacesContext, type WorkPlace } from "@/hooks/use-running-work";

/**
 * Keeps the running answers and tasks above the views, so that they go on while the person looks
 * at another task or at the settings. Only a stop button or closing the app ends them.
 */
export function RunningWorkProvider({ children }: { children: ReactNode }) {
  const stream = useCompletionStream();
  const agent = useAgentRunner();
  // An answer changes with every piece of text, but where the work goes on does not.
  const answering = Object.values(stream.streaming)
    .map(({ chatId, projectId }) => `${chatId}\n${projectId}`)
    .join("\n\n");
  const places = useMemo<WorkPlace[]>(
    () => [
      ...Object.values(agent.places),
      ...answering
        .split("\n\n")
        .filter(Boolean)
        .map((place) => {
          const [chatId, projectId] = place.split("\n");
          return { chatId, projectId };
        }),
    ],
    [agent.places, answering],
  );

  return (
    <WorkPlacesContext value={places}>
      <RunningWorkContext value={{ stream, agent }}>{children}</RunningWorkContext>
    </WorkPlacesContext>
  );
}
