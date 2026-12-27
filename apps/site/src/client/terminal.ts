/** The answers are in the page, in its language, so this only shows them. */
export function setUpTerminal(terminal: HTMLElement, setDay: (day: number) => void): void {
  const form = terminal.querySelector("form");
  const input = terminal.querySelector("input");
  const log = terminal.querySelector<HTMLElement>("[data-log]");
  const answers = [...terminal.querySelectorAll<HTMLElement>("[data-answer]")];

  if (!form || !input || !log) {
    return;
  }

  const run = (text: string) => {
    const command = text.trim().toLowerCase();

    if (!command) {
      return;
    }

    if (command === "clear") {
      log.replaceChildren();
      return;
    }

    const answer =
      answers.find(({ dataset }) => dataset.answer === command) ??
      answers.find(({ dataset }) => dataset.answer === "unknown");
    const line = document.createElement("b");
    line.textContent = `> ${command}\n`;
    log.replaceChildren(line, answer?.textContent ?? "");

    if (answer?.dataset.time) {
      setDay(Number(answer.dataset.time));
    }

    if (command === "get") {
      document.querySelector("#get")?.scrollIntoView();
    }
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run(input.value);
    input.value = "";
  });

  for (const button of terminal.querySelectorAll<HTMLElement>("[data-command]")) {
    button.addEventListener("click", () => run(button.dataset.command ?? ""));
  }

  for (const part of terminal.querySelectorAll<HTMLElement>("[data-needs-script]")) {
    part.hidden = false;
  }
}
