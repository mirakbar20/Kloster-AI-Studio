const reduced = matchMedia("(prefers-reduced-motion: reduce)");

/** The visitor's system asks for no motion, or the visitor stopped it on the page. */
export const isStill = () => reduced.matches || document.documentElement.hasAttribute("data-still");

/** WCAG 2.2.2: what moves by itself for more than five seconds can be stopped. */
export function setUpMotionButtons(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-motion]");

  for (const button of buttons) {
    button.hidden = reduced.matches;
    button.addEventListener("click", () => {
      const still = document.documentElement.toggleAttribute("data-still");

      for (const each of buttons) {
        const label = each.querySelector("[data-label]") ?? each;
        label.textContent = (still ? each.dataset.start : each.dataset.stop) ?? "";
      }
    });
  }
}
