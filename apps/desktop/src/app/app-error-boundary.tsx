import { RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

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
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex h-dvh items-center justify-center bg-background p-6">
          <div className="w-full max-w-md rounded-xl border border-line bg-surface p-6 text-center shadow-panel">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm leading-6 text-ink-muted">
              The workspace hit an unexpected error. Reload to continue; local files are untouched.
            </p>
            <Button className="mt-5" onClick={() => window.location.reload()}>
              <RotateCcw aria-hidden="true" />
              Reload workspace
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
