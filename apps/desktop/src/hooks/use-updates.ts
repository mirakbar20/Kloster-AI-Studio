import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { isDesktopRuntime } from "@/services/tauri";
import {
  checkForUpdate,
  getUpdateInfo,
  installUpdate,
  type UpdateProgress,
} from "@/services/updates";
import { useUIStore } from "@/stores/ui-store";

const HALF_A_DAY = 12 * 60 * 60 * 1_000;
const INSTALL_KEY = ["updates", "install"];
const PROGRESS_KEY = ["updates", "progress"];

export function useUpdateInfo() {
  return useQuery({
    queryKey: ["updates", "info"],
    queryFn: getUpdateInfo,
    enabled: isDesktopRuntime(),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** Looks at start and twice a day, unless the person turned that off. `refetch` looks at once. */
export function useAvailableUpdate() {
  const info = useUpdateInfo();
  const lookForUpdates = useUIStore((state) => state.lookForUpdates);

  return useQuery({
    queryKey: ["updates", "available"],
    queryFn: checkForUpdate,
    enabled: lookForUpdates && info.isSuccess && info.data.mode !== "off",
    staleTime: HALF_A_DAY,
    gcTime: Number.POSITIVE_INFINITY,
    refetchInterval: HALF_A_DAY,
    refetchIntervalInBackground: true,
  });
}

/** The state is shared: an update goes on when the person leaves the settings and comes back. */
export function useInstallUpdate() {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationKey: INSTALL_KEY,
    mutationFn: (version: string) => {
      queryClient.setQueryData<UpdateProgress>(PROGRESS_KEY, { percent: null });
      return installUpdate(version, (progress) =>
        queryClient.setQueryData<UpdateProgress>(PROGRESS_KEY, progress),
      );
    },
  });
  const last = useMutationState({
    filters: { mutationKey: INSTALL_KEY },
    select: ({ state }) => ({ status: state.status, error: state.error }),
  }).at(-1);
  const progress = useQuery<UpdateProgress>({
    queryKey: PROGRESS_KEY,
    queryFn: () => ({ percent: null }),
    enabled: false,
  });

  return {
    install: mutate,
    isInstalling: last?.status === "pending" || last?.status === "success",
    error: last?.status === "error" ? last.error : null,
    percent: progress.data?.percent ?? null,
  };
}
