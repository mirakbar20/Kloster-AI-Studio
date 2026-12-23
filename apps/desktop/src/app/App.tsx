import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppErrorBoundary } from "@/app/app-error-boundary";
import { AppShell } from "@/app/app-shell";
import { TooltipProvider } from "@/components/ui/tooltip";

// Projects, tasks, and even the model can be on this computer. By default, TanStack Query waits for the
// internet before it asks for anything.
const queryClient = new QueryClient({
  defaultOptions: {
    mutations: { networkMode: "always" },
    queries: {
      networkMode: "always",
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={250} skipDelayDuration={80}>
          <AppShell />
        </TooltipProvider>
      </QueryClientProvider>
    </AppErrorBoundary>
  );
}
