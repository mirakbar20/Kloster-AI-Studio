import type { SelectedModel } from "@kloster/ai-protocol";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { MessageAttachment } from "@/types/message";
import type { RightPanelTab, WorkspaceMode, WorkspaceView } from "@/types/workspace";

/** A task written on Home, on its way to Chat. It lives in memory only and is never persisted. */
export interface TaskDraft {
  content: string;
  attachments: MessageAttachment[];
}

export interface UIState {
  view: WorkspaceView;
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
  composerMode: WorkspaceMode;
  reduceMotion: boolean;
  activeProjectId: string | null;
  activeChatId: string | null;
  selectedModel: SelectedModel | null;
  taskDraft: TaskDraft | null;
}

interface UIActions {
  setView: (view: WorkspaceView) => void;
  toggleSidebar: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  toggleRightPanel: () => void;
  setRightPanelOpen: (open: boolean) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  setComposerMode: (mode: WorkspaceMode) => void;
  setReduceMotion: (enabled: boolean) => void;
  setActiveProjectId: (projectId: string | null) => void;
  setActiveChatId: (chatId: string | null) => void;
  startNewTask: () => void;
  sendTaskToChat: (draft: TaskDraft) => void;
  clearTaskDraft: () => void;
  setSelectedModel: (model: SelectedModel | null) => void;
  resetUiPreferences: () => void;
}

export type UIStore = UIState & UIActions;

export const initialUIState: UIState = {
  view: "home",
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  rightPanelOpen: false,
  rightPanelTab: "context",
  composerMode: "agent",
  reduceMotion: false,
  activeProjectId: null,
  activeChatId: null,
  selectedModel: null,
  taskDraft: null,
};

export const useUIStore = create<UIStore>()(
  persist(
    (set) => ({
      ...initialUIState,
      setView: (view) => set({ view, mobileSidebarOpen: false }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setMobileSidebarOpen: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
      toggleRightPanel: () => set((state) => ({ rightPanelOpen: !state.rightPanelOpen })),
      setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
      setRightPanelTab: (rightPanelTab) => set({ rightPanelTab }),
      setComposerMode: (composerMode) => set({ composerMode }),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
      setActiveProjectId: (activeProjectId) =>
        set((state) => ({
          activeProjectId,
          activeChatId: state.activeProjectId === activeProjectId ? state.activeChatId : null,
        })),
      setActiveChatId: (activeChatId) => set({ activeChatId }),
      startNewTask: () => set({ view: "chat", activeChatId: null, mobileSidebarOpen: false }),
      sendTaskToChat: (taskDraft) =>
        set({ taskDraft, view: "chat", activeChatId: null, mobileSidebarOpen: false }),
      clearTaskDraft: () => set({ taskDraft: null }),
      setSelectedModel: (selectedModel) => set({ selectedModel }),
      resetUiPreferences: () => set({ ...initialUIState }),
    }),
    {
      name: "kloster.ui.v1",
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        rightPanelOpen: state.rightPanelOpen,
        rightPanelTab: state.rightPanelTab,
        composerMode: state.composerMode,
        reduceMotion: state.reduceMotion,
        activeProjectId: state.activeProjectId,
        activeChatId: state.activeChatId,
        selectedModel: state.selectedModel,
      }),
    },
  ),
);

export function resetUIStoreForTests(): void {
  useUIStore.setState(initialUIState);
}
