import { useNewYearLook } from "@/hooks/use-new-year-look";
import { cn } from "@/lib/utils";
import type { WorkspaceMode } from "@/types/workspace";

/** The member of the Kloster crew who stands for a way of working. The name is always beside it. */
export function Helper({ mode, className }: { mode: WorkspaceMode; className?: string }) {
  const folder = useNewYearLook() ? "/brand/winter" : "/brand";

  return (
    <img
      src={`${folder}/${mode}.svg`}
      alt=""
      className={cn("helper size-12 object-contain object-bottom", className)}
    />
  );
}
