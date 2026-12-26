type Step = "pending" | "approved" | "applied" | "rejected";

export function setUpDemo(demo: HTMLElement): void {
  const find = (selector: string) => demo.querySelector<HTMLElement>(selector);
  const next = find("[data-demo-next]");
  const reject = find("[data-demo-reject]");
  const reset = find("[data-demo-reset]");
  const status = find("[data-demo-status]");
  const before = find('[data-demo-file="before"]');
  const after = find('[data-demo-file="after"]');

  if (!next || !reject || !reset || !status || !before || !after) {
    return;
  }

  /** Each button and the status carry their texts for the steps in this language. */
  const say = (element: HTMLElement, step: string) => {
    element.textContent = element.dataset[step] ?? "";
  };
  const report = (step: Step) => {
    const text = document.createElement("span");
    text.className = "animate-fade-in";
    text.textContent = status.dataset[step] ?? "";
    status.replaceChildren(text);
  };
  const show = (step: Step) => {
    demo.dataset.step = step;
    report(step);
    before.hidden = step === "applied";
    after.hidden = step !== "applied";
    say(next, step === "approved" ? "second" : "first");
    say(reject, step === "approved" ? "second" : "first");
  };

  next.addEventListener("click", (event) => {
    // The second click of a double click must not approve and write in one go.
    if (event.detail > 1) {
      return;
    }

    if (demo.dataset.step === "approved") {
      show("applied");
      reset.focus();
    } else {
      show("approved");
    }
  });
  reject.addEventListener("click", () => {
    show("rejected");
    reset.focus();
  });
  reset.addEventListener("click", () => {
    show("pending");
    next.focus();
  });
}
