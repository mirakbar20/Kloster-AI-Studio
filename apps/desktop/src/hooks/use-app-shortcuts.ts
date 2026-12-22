import { useEffect } from "react";
import { useUIStore } from "@/stores/ui-store";

export function useAppShortcuts(): void {
  const setView = useUIStore((state) => state.setView);
  const startNewTask = useUIStore((state) => state.startNewTask);
  const toggleSidebar = useUIStore((state) => state.toggleSidebar);
  const toggleRightPanel = useUIStore((state) => state.toggleRightPanel);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const modifier = event.ctrlKey || event.metaKey;

      if (!modifier || event.altKey || event.isComposing) {
        return;
      }

      const key = event.key.toLowerCase();

      if (key === "b") {
        event.preventDefault();
        if (event.shiftKey) {
          toggleRightPanel();
        } else {
          toggleSidebar();
        }
        return;
      }

      if (key === "n") {
        event.preventDefault();
        startNewTask();
        return;
      }

      if (key === ",") {
        event.preventDefault();
        setView("settings");
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [setView, startNewTask, toggleRightPanel, toggleSidebar]);
}
