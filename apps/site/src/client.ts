import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles.css";

type Step = "pending" | "approved" | "applied" | "rejected";

const STATUS: Record<Step, string> = {
  pending: "Not changed. The app is waiting for you.",
  approved: "Still not changed. You approved the change, and the next step writes it.",
  applied: "Changed. Lines 3 to 5 are new.",
  rejected: "Not changed. The proposal is closed.",
};

function setUpDemo(demo: HTMLElement): void {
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

  const show = (step: Step) => {
    demo.dataset.step = step;
    status.textContent = STATUS[step];
    before.hidden = step === "applied";
    after.hidden = step !== "applied";
    next.textContent = step === "approved" ? "Write to file" : "Approve change";
    reject.textContent = step === "approved" ? "Do not write" : "Reject";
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

document.querySelectorAll<HTMLElement>("[data-demo]").forEach(setUpDemo);
