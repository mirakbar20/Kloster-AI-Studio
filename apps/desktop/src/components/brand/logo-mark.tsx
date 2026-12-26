import { MarkFace } from "@/components/brand/mark-face";
import { useNewYearLook } from "@/hooks/use-new-year-look";
import { cn } from "@/lib/utils";

/** `lit`: work goes on somewhere. `working`: this is the place where the model is thinking. */
export type MarkMood = "rest" | "lit" | "working";

/** The head of the helper. It says nothing by itself: a text beside it always does. */
export function LogoMark({ className, mood = "rest" }: { className?: string; mood?: MarkMood }) {
  const src = useNewYearLook() ? "/brand/winter/mark-base.svg" : "/brand/mark-base.svg";

  return (
    <span className={cn("mark size-7", className)} data-mood={mood}>
      <img src={src} alt="" />
      <MarkFace />
    </span>
  );
}
