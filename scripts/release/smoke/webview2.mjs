// Looks into a WebView2 window that was opened with a debugging port, as a person would.
//   webview2.mjs <port> text <text>     waits until the window shows the text, and prints all of it
//   webview2.mjs <port> press <button>  waits for a button with exactly this name, and presses it
const [port, action, wanted] = process.argv.slice(2);
const deadline = Date.now() + 40_000;
const name = JSON.stringify(wanted);
const expressions = {
  text: `document.body.innerText.includes(${name}) && document.body.innerText`,
  press: `(() => {
    const button = [...document.querySelectorAll("button")].find(
      (item) => (item.getAttribute("aria-label") ?? item.innerText).trim() === ${name},
    );
    if (!button || button.disabled) return false;
    button.click();
    return ${name} + " was pressed.";
  })()`,
};

async function evaluate(expression) {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find(({ type }) => type === "page");

  if (!page) {
    return null;
  }

  const socket = new WebSocket(page.webSocketDebuggerUrl);

  try {
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
    });
    socket.send(
      JSON.stringify({
        id: 1,
        method: "Runtime.evaluate",
        params: { expression, returnByValue: true },
      }),
    );
    const answer = await new Promise((resolve, reject) => {
      socket.onmessage = ({ data }) => resolve(JSON.parse(data));
      socket.onerror = reject;
    });
    return answer.result?.result?.value ?? null;
  } finally {
    socket.close();
  }
}

while (Date.now() < deadline) {
  const answer = await evaluate(expressions[action]).catch(() => null);

  if (answer) {
    console.log(answer);
    process.exit(0);
  }

  await new Promise((resolve) => setTimeout(resolve, 500));
}

const shown = await evaluate("document.body.innerText").catch(() => null);
console.error(`${action} ${name} failed. The window shows: ${shown || "nothing"}`);
process.exit(1);
