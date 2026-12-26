const RISE = [
  { opacity: 0, transform: "translateY(20px)" },
  { opacity: 1, transform: "translateY(0)" },
];

/**
 * The parts below the first screen rise into view once, when the reader reaches them. They are hidden
 * only here, so that a page without scripts, with reduced motion, or on paper always shows everything.
 */
export function setUpReveal(): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const parts = [...document.querySelectorAll<HTMLElement>("[data-reveal]")].filter(
    (part) => part.getBoundingClientRect().top > innerHeight,
  );
  const show = (part: HTMLElement) => {
    part.style.opacity = "";
    observer.unobserve(part);
  };
  const observer = new IntersectionObserver(
    (entries) => {
      let order = 0;

      for (const { target, isIntersecting, boundingClientRect } of entries) {
        const part = target as HTMLElement;

        if (!isIntersecting) {
          continue;
        }

        show(part);

        if (boundingClientRect.bottom > 0) {
          part.animate(RISE, {
            duration: 500,
            delay: Math.min(order, 5) * 70,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
            fill: "backwards",
          });
          order += 1;
        }
      }
    },
    // Everything above the window counts as reached: the reader may have jumped over it.
    { rootMargin: "1000000px 0px -8% 0px" },
  );

  for (const part of parts) {
    part.style.opacity = "0";
    observer.observe(part);
  }

  addEventListener("beforeprint", () => parts.forEach(show));
}
