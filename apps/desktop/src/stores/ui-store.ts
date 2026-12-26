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

/** The one task that Autopilot may act in. It lives in memory only and is never persisted. */
export interface AutoPilot {
  /** `null` until the new task that it was turned on for has a chat. */
  chatId: string | null;
  /** When the person accepted the risk. What went wrong before that does not stop it again. */
  since: number;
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
  /** Lights, caps, and snow around the New Year. */
  newYearLook: boolean;
  /** Ask at start and twice a day whether there is a new version of the app. */
  lookForUpdates: boolean;
  /** Runs without asking after an explicit risk acceptance; off when `null` or after a restart. */
  autoPilot: AutoPilot | null;
  /** Why Autopilot turned itself off, kept here because the task may not be on screen by then. */
  autoPilotStop: { runId: string; reason: string } | null;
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
  setNewYearLook: (enabled: boolean) => void;
  setLookForUpdates: (enabled: boolean) => void;
  enableAutoPilot: (chatId: string | null) => void;
  /** Ties an Autopilot that was turned on before its task had a chat to that chat. */
  bindAutoPilot: (chatId: string) => void;
  stopAutoPilot: (runId: string, reason: string) => void;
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
  newYearLook: true,
  lookForUpdates: true,
  autoPilot: null,
  autoPilotStop: null,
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
      setNewYearLook: (newYearLook) => set({ newYearLook }),
      setLookForUpdates: (lookForUpdates) => set({ lookForUpdates }),
      enableAutoPilot: (chatId) =>
        set({ autoPilot: { chatId, since: Date.now() }, autoPilotStop: null }),
      bindAutoPilot: (chatId) =>
        set(({ autoPilot }) =>
          autoPilot?.chatId === null ? { autoPilot: { ...autoPilot, chatId } } : {},
        ),
      stopAutoPilot: (runId, reason) => set({ autoPilot: null, autoPilotStop: { runId, reason } }),
      disableAutoPilot: () => set({ autoPilot: null }),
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
        newYearLook: state.newYearLook,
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
