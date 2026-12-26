import { isNewYearSeason } from "@/lib/new-year";
import { useUIStore } from "@/stores/ui-store";

/** Whether the interface is dressed for the New Year: the season is on and the person keeps it. */
export function useNewYearLook(): boolean {
  const wanted = useUIStore((state) => state.newYearLook);
  return wanted && isNewYearSeason(new Date());
}
