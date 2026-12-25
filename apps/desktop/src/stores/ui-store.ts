import type { SelectedModel } from "@kloster/ai-protocol";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { detectLanguage, type Language } from "@/i18n/language";
import type { MessageAttachment } from "@/types/message";
import type { RightPanelTab, SettingsTab, WorkspaceMode, WorkspaceView } from "@/types/workspace";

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
  language: Language;
  /** False until the first project and model are in place, or the person skips the setup. */
  setupDone: boolean;
  reduceMotion: boolean;
  /** Ask at start and twice a day whether there is a new version of the app. */
  lookForUpdates: boolean;
  /** Runs without asking after an explicit risk acceptance; turns off when the app closes. */
  autoPilot: boolean;
  /** The settings tab to open next; it lives in memory only. */
  settingsSection: SettingsTab | null;
  activeProjectId: string | null;
  activeChatId: string | null;
  selectedModel: SelectedModel | null;
  taskDraft: TaskDraft | null;
  /** Unsent text by the place it was written in. It lives in memory only. */
  drafts: Record<string, TaskDraft>;
}

interface UIActions {
  setView: (view: WorkspaceView) => void;
  openSettings: (tab?: SettingsTab) => void;
  toggleSidebar: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  toggleRightPanel: () => void;
  setRightPanelOpen: (open: boolean) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  setComposerMode: (mode: WorkspaceMode) => void;
  setLanguage: (language: Language) => void;
  finishSetup: () => void;
  setReduceMotion: (enabled: boolean) => void;
  setLookForUpdates: (enabled: boolean) => void;
  enableAutoPilot: () => void;
  disableAutoPilot: () => void;
  setActiveProjectId: (projectId: string | null) => void;
  setActiveChatId: (chatId: string | null) => void;
  startNewTask: () => void;
  sendTaskToChat: (draft: TaskDraft) => void;
  clearTaskDraft: () => void;
  /** `null` forgets the draft. */
  saveDraft: (place: string, draft: TaskDraft | null) => void;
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
  language: detectLanguage(),
  setupDone: false,
  reduceMotion: false,
  lookForUpdates: true,
  autoPilot: false,
  settingsSection: null,
  activeProjectId: null,
  activeChatId: null,
  selectedModel: null,
  taskDraft: null,
  drafts: {},
};

export const useUIStore = create<UIStore>()(
  persist(
    (set) => ({
      ...initialUIState,
      setView: (view) => set({ view, settingsSection: null, mobileSidebarOpen: false }),
      openSettings: (tab = "general") =>
        set({ view: "settings", settingsSection: tab, mobileSidebarOpen: false }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setMobileSidebarOpen: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
      toggleRightPanel: () => set((state) => ({ rightPanelOpen: !state.rightPanelOpen })),
      setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
      setRightPanelTab: (rightPanelTab) => set({ rightPanelTab }),
      setComposerMode: (composerMode) => set({ composerMode }),
      setLanguage: (language) => set({ language }),
      finishSetup: () => set({ setupDone: true }),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
      setLookForUpdates: (lookForUpdates) => set({ lookForUpdates }),
      enableAutoPilot: () => set({ autoPilot: true }),
      disableAutoPilot: () => set({ autoPilot: false }),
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
      saveDraft: (place, draft) =>
        set((state) => {
          const drafts = { ...state.drafts };
          delete drafts[place];
          return { drafts: draft ? { ...drafts, [place]: draft } : drafts };
        }),
      setSelectedModel: (selectedModel) => set({ selectedModel }),
      resetUiPreferences: () =>
        set({
          sidebarCollapsed: initialUIState.sidebarCollapsed,
          rightPanelOpen: initialUIState.rightPanelOpen,
          rightPanelTab: initialUIState.rightPanelTab,
          composerMode: initialUIState.composerMode,
          reduceMotion: initialUIState.reduceMotion,
          autoPilot: initialUIState.autoPilot,
        }),
    }),
    {
      name: "kloster.ui.v1",
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        rightPanelOpen: state.rightPanelOpen,
        rightPanelTab: state.rightPanelTab,
        composerMode: state.composerMode,
        language: state.language,
        setupDone: state.setupDone,
        reduceMotion: state.reduceMotion,
        lookForUpdates: state.lookForUpdates,
        // autoPilot is deliberately session-only and never persisted.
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
