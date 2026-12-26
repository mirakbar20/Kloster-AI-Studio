import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { NewYearCrew, NewYearSky } from "@/components/brand/new-year";
import { Composer } from "@/components/chat/composer";
import { SetupSteps } from "@/components/home/setup-steps";
import { RecentTasks, WaitingTasks } from "@/components/home/task-list";
import { splitTasks } from "@/components/home/tasks";
import { Button } from "@/components/ui/button";
import { useChats } from "@/hooks/use-chats";
import { useDurableAttention } from "@/hooks/use-durable-attention";
import { useActiveProject } from "@/hooks/use-projects";
import { useWorkPlace } from "@/hooks/use-running-work";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { isDesktopRuntime } from "@/services/tauri";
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
  const { home: t, chat } = useT();
  const chats = useChats(project.id);
  const attention = useDurableAttention(project.id);
  const sendTaskToChat = useUIStore((state) => state.sendTaskToChat);
  const setActiveChatId = useUIStore((state) => state.setActiveChatId);
  const setView = useUIStore((state) => state.setView);
  const working = useWorkPlace() !== null;
  const { waiting, recent } = splitTasks(chats.data ?? [], attention.data ?? []);

  const openChat = (chatId: string) => {
    setActiveChatId(chatId);
    setView("chat");
  };

  return (
    <>
      <Heading>{t.newTask(project.name)}</Heading>
      <Composer
        place={`home:${project.id}`}
        variant="hero"
        autoFocus
        disabled={working}
        hint={working ? chat.workingElsewhere : undefined}
        className="mt-5"
        projectId={project.id}
        projectRootPath={project.rootPath}
        onSubmit={sendTaskToChat}
      />
      <div className="mt-10 space-y-10">
        {chats.isError ? (
          <p className="text-sm text-danger" role="alert">
            {describeError(chats.error)}
          </p>
        ) : null}
        <WaitingTasks tasks={waiting} onOpen={openChat} />
        <RecentTasks chats={recent} onOpen={openChat} />
      </div>
    </>
  );
}

function PreviewHome() {
  const t = useT().home;

  return (
    <>
      <Heading>{t.previewTitle}</Heading>
      <p className="mt-3 max-w-xl text-sm leading-6 text-ink-muted">{t.previewDetail}</p>
      <Composer place="preview" variant="hero" className="mt-6" />
    </>
  );
}

export function HomeView() {
  const t = useT();
  const { project, isPending, isError, error, refetch } = useActiveProject();

  let content: ReactNode;

  if (!isDesktopRuntime()) {
    content = <PreviewHome />;
  } else if (isPending) {
    content = (
      <>
        <h1 className="sr-only">{t.shell.home}</h1>
        <p className="flex items-center gap-2 text-sm text-ink-subtle">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {t.home.loadingProject}
        </p>
      </>
    );
  } else if (isError) {
    content = (
      <>
        <Heading>{t.home.projectsFailed}</Heading>
        <p className="mt-3 text-sm text-danger" role="alert">
          {describeError(error)}
        </p>
        <Button className="mt-4" onClick={refetch}>
          {t.common.tryAgain}
        </Button>
      </>
    );
  } else {
    content = project ? (
      <ProjectHome key={project.id} project={project} />
    ) : (
      <>
        <Heading>{t.home.setup.title}</Heading>
        <div className="mt-8">
          <SetupSteps project={null} />
        </div>
      </>
    );
  }

  return (
    <div className="relative h-full min-h-0">
      <NewYearSky />
      <div className="scrollbar-thin relative h-full overflow-y-auto px-4 md:px-8">
        <div className="mx-auto w-full max-w-[45rem] pb-12 pt-10 md:pt-14">
          {content}
          <NewYearCrew />
        </div>
      </div>
    </div>
  );
}
