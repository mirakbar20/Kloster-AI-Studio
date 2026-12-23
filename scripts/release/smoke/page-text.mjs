// Asks a WebView2 window, opened with a debugging port, what it shows. Fails unless the expected text is
// there. Usage: page-text.mjs <port> <expected text>
const [port, expected] = process.argv.slice(2);
const deadline = Date.now() + 40_000;

async function visibleText() {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find(({ type }) => type === "page");

  if (!page) {
    return "";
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
        params: { expression: "document.body.innerText", returnByValue: true },
      }),
    );
    const answer = await new Promise((resolve, reject) => {
      socket.onmessage = ({ data }) => resolve(JSON.parse(data));
      socket.onerror = reject;
    });
    return String(answer.result?.result?.value ?? "");
  } finally {
    socket.close();
  }
}

let text = "";

while (Date.now() < deadline) {
  text = await visibleText().catch(() => "");

  if (text.includes(expected)) {
    console.log(text);
    process.exit(0);
  }

  await new Promise((resolve) => setTimeout(resolve, 500));
}

console.error(`"${expected}" did not appear. The window shows: ${text || "nothing"}`);
process.exit(1);
