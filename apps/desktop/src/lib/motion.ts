/** For movement started by code. The styles handle everything that CSS moves. */
export function prefersLessMotion(): boolean {
  return (
    document.documentElement.dataset.reduceMotion === "true" ||
    typeof Element.prototype.animate !== "function" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
