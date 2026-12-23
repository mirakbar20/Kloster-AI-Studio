import { cn } from "@/lib/utils";

/** A path on one line. When space runs out, the folders are shortened before the file name. */
export function FilePath({ path, className }: { path: string; className?: string }) {
  const nameStart = path.lastIndexOf("/");

  if (nameStart <= 0) {
    return (
      <span className={cn("block truncate", className)} title={path}>
        {path}
      </span>
    );
  }

  return (
    <span className={cn("relative flex min-w-0", className)} title={path}>
      <span className="sr-only">{path}</span>
      <span aria-hidden="true" className="shrink-[9999] truncate">
        {path.slice(0, nameStart)}
      </span>
      <span aria-hidden="true" className="truncate">
        {path.slice(nameStart)}
      </span>
    </span>
  );
}
