import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  addProject,
  listProjects,
  markProjectOpened,
  removeProject,
  renameProject,
} from "@/services/projects";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";
import type { Project } from "@/types/project";

export const projectKeys = {
  all: ["projects"] as const,
};

export function useProjects() {
  return useQuery({
    queryKey: projectKeys.all,
    queryFn: listProjects,
    enabled: isDesktopRuntime(),
    staleTime: 15_000,
  });
}

export function useActiveProject(): {
  project: Project | null;
  projects: Project[];
  isPending: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
} {
  const projects = useProjects();
  const activeProjectId = useUIStore((state) => state.activeProjectId);
  const setActiveProjectId = useUIStore((state) => state.setActiveProjectId);

  const activeProject = projects.data?.find((project) => project.id === activeProjectId) ?? null;

  useEffect(() => {
    if (!projects.data) {
      return;
    }

    if (projects.data.length === 0) {
      if (activeProjectId !== null) {
        setActiveProjectId(null);
      }

      return;
    }

    if (!activeProject) {
      setActiveProjectId(projects.data[0].id);
    }
  }, [activeProject, activeProjectId, projects.data, setActiveProjectId]);

  return {
    project: activeProject ?? projects.data?.[0] ?? null,
    projects: projects.data ?? [],
    isPending: projects.isPending,
    isError: projects.isError,
    error: projects.error,
    refetch: projects.refetch,
  };
}

export function useAddProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => addProject(),
    onSuccess: (project) => {
      if (!project) {
        return;
      }

      useUIStore.getState().setActiveProjectId(project.id);
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

export function useRenameProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => renameProject(id, name),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

export function useRemoveProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => removeProject(id),
    onSuccess: (_result, id) => {
      const state = useUIStore.getState();

      if (state.activeProjectId === id) {
        state.setActiveProjectId(null);
      }

      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

export function useMarkProjectOpened() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => markProjectOpened(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}
