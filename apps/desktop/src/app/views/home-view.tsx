import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Composer } from "@/components/chat/composer";
import { FirstSteps } from "@/components/home/first-steps";
import { RecentTasks, WaitingTasks } from "@/components/home/task-list";
import { splitTasks } from "@/components/home/tasks";
import { Button } from "@/components/ui/button";
import { useChats } from "@/hooks/use-chats";
import { useDurableAttention } from "@/hooks/use-durable-attention";
import { useActiveProject, useAddProject } from "@/hooks/use-projects";
import { isDesktopRuntime, toErrorMessage } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";
import type { Project } from "@/types/project";

function Heading({ children }: { children: ReactNode }) {
  return (
    <h1 className="text-balance break-words text-2xl font-semibold tracking-tight text-foreground md:text-[1.75rem] md:leading-9">
      {children}
    </h1>
  );
}

function ProjectHome({ project }: { project: Project }) {
  const chats = useChats(project.id);
  const attention = useDurableAttention(project.id);
  const sendTaskToChat = useUIStore((state) => state.sendTaskToChat);
  const setActiveChatId = useUIStore((state) => state.setActiveChatId);
  const setView = useUIStore((state) => state.setView);
  const { waiting, recent } = splitTasks(chats.data ?? [], attention.data ?? []);

  const openChat = (chatId: string) => {
    setActiveChatId(chatId);
    setView("chat");
  };

  return (
    <>
      <Heading>New task in {project.name}</Heading>
      <Composer
        variant="hero"
        autoFocus
        className="mt-5"
        projectId={project.id}
        projectRootPath={project.rootPath}
        onSubmit={sendTaskToChat}
      />
      <div className="mt-10 space-y-10">
        {chats.isError ? (
          <p className="text-sm text-danger" role="alert">
            {toErrorMessage(chats.error)}
          </p>
        ) : null}
        <WaitingTasks tasks={waiting} onOpen={openChat} />
        <RecentTasks chats={recent} onOpen={openChat} />
      </div>
    </>
  );
}

function FirstRun() {
  const addProject = useAddProject();
  const setView = useUIStore((state) => state.setView);
  const hasModel = useUIStore((state) => state.selectedModel !== null);

  return (
    <>
      <Heading>Start with a project folder</Heading>
      <div className="mt-6">
        <FirstSteps
          hasModel={hasModel}
          addingProject={addProject.isPending}
          onChooseFolder={() => addProject.mutate()}
          onConnectModel={() => setView("settings")}
        />
      </div>
      {addProject.isError ? (
        <p className="mt-4 text-sm text-danger" role="alert">
          {toErrorMessage(addProject.error)}
        </p>
      ) : null}
    </>
  );
}

function PreviewHome() {
  return (
    <>
      <Heading>Kloster runs in the desktop app</Heading>
      <p className="mt-3 max-w-xl text-sm leading-6 text-ink-muted">
        This is a browser preview of the interface. Projects, models and tasks need the desktop app,
        so nothing here can read files or send a task. Start the app with{" "}
        <span className="whitespace-nowrap font-mono">pnpm tauri dev</span>.
      </p>
      <Composer variant="hero" className="mt-6" />
    </>
  );
}

export function HomeView() {
  const { project, isPending, isError, error, refetch } = useActiveProject();

  let content: ReactNode;

  if (!isDesktopRuntime()) {
    content = <PreviewHome />;
  } else if (isPending) {
    content = (
      <>
        <h1 className="sr-only">Home</h1>
        <p className="flex items-center gap-2 text-sm text-ink-subtle">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Loading project…
        </p>
      </>
    );
  } else if (isError) {
    content = (
      <>
        <Heading>Your projects could not be loaded</Heading>
        <p className="mt-3 text-sm text-danger" role="alert">
          {toErrorMessage(error)}
        </p>
        <Button className="mt-4" onClick={refetch}>
          Try again
        </Button>
      </>
    );
  } else {
    content = project ? <ProjectHome key={project.id} project={project} /> : <FirstRun />;
  }

  return (
    <div className="scrollbar-thin h-full overflow-y-auto px-4 md:px-8">
      <div className="mx-auto w-full max-w-3xl pb-12 pt-12 md:pt-20">{content}</div>
    </div>
  );
}
