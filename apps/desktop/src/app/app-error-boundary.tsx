import { RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { ProblemReport } from "@/components/settings/problem-report";
import { Button } from "@/components/ui/button";
import { getMessages } from "@/i18n";
import { noteScreenProblem } from "@/services/problems";
import { isDesktopRuntime } from "@/services/tauri";

interface AppErrorBoundaryProps {
  children?: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Unhandled workspace error", error, info.componentStack);
    noteScreenProblem(error);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      const { report, shell } = getMessages();

      return (
        <div className="flex h-dvh overflow-y-auto bg-background p-6">
          <div className="m-auto w-full max-w-lg rounded-xl border border-line bg-surface p-6 text-center shadow-panel">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              {shell.crashTitle}
            </h1>
            <p className="mt-2 text-sm leading-6 text-ink-muted">{shell.crashDetail}</p>
            <Button variant="primary" className="mt-5" onClick={() => window.location.reload()}>
              <RotateCcw aria-hidden="true" />
              {shell.reload}
            </Button>
            {isDesktopRuntime() ? (
              <div className="mt-6 border-t border-line pt-5 text-left">
                <h2 className="text-sm font-semibold text-foreground">{report.title}</h2>
                <p className="mb-5 mt-1 text-sm leading-6 text-ink-muted">{report.detail}</p>
                <ProblemReport />
              </div>
            ) : null}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
