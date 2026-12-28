/** The menu opens and closes without a script. This closes it on Escape and on a click elsewhere. */
export function setUpLanguageMenu(): void {
  const menu = document.querySelector<HTMLDetailsElement>("[data-languages]");

  if (!menu) {
    return;
  }

  document.addEventListener("click", ({ target }) => {
    if (!menu.contains(target as Node)) {
      menu.open = false;
    }
  });
  menu.addEventListener("focusout", ({ relatedTarget }) => {
    if (relatedTarget && !menu.contains(relatedTarget as Node)) {
      menu.open = false;
    }
  });
  menu.addEventListener("keydown", ({ key }) => {
    if (key === "Escape" && menu.open) {
      menu.open = false;
      menu.querySelector("summary")?.focus();
    }
  });
}
