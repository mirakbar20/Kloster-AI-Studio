import { create } from "zustand";

export interface McpCheck {
  busy: boolean;
  /** What went wrong, and the words of the server about it. */
  error: { text: string; detail: string } | null;
}

/** Connecting can take minutes, so its progress and result outlive the settings page. */
export const useMcpChecks = create<{
  checks: Record<string, McpCheck>;
  setCheck: (id: string, check: McpCheck) => void;
}>()((set) => ({
  checks: {},
  setCheck: (id, check) => set((state) => ({ checks: { ...state.checks, [id]: check } })),
}));
