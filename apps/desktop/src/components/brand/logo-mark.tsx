import { useNewYearLook } from "@/hooks/use-new-year-look";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  const src = useNewYearLook() ? "/brand/winter/mark.svg" : "/kloster-mark.svg";
  return <img src={src} alt="" className={cn("size-7", className)} />;
}
