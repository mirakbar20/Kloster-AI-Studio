const { chromium } = require("playwright"),
  fs = require("fs"),
  { spawn } = require("child_process"),
  http = require("http"),
  path = require("path");
// node render.js stills <scale> <t...>   |   node render.js part <from> <to> <file>
const [mode, ...a] = process.argv.slice(2);
(async () => {
  const srv = http
    .createServer((q, r) => {
      if (q.url.startsWith("/film")) {
        r.setHeader("content-type", "text/javascript");
        r.end(fs.readFileSync(path.join(__dirname, "bundle.js")));
      } else {
        r.setHeader("content-type", "text/html");
        r.end(
          '<meta charset=utf8><body style="margin:0"><script type=module src=/film.js></script>',
        );
      }
    })
    .listen(0);
  const b = await chromium.launch({
    args: [
      "--use-angle=swiftshader",
      "--use-gl=angle",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });
  const p = await b.newPage();
  p.on("console", (m) => m.type() === "error" && console.log(m.text()));
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto(`http://localhost:${srv.address().port}/?s=${mode === "stills" ? a[0] : 1}`);
  await p.waitForFunction(() => window.ready);
  await p.evaluate(() => window.ready);
  const get = async (t) =>
    Buffer.from((await p.evaluate((t) => window.frame(t), t)).split(",")[1], "base64");
  if (mode === "stills") {
    fs.mkdirSync("stills", { recursive: true });
    for (const t of a.slice(1)) {
      const s = Date.now();
      fs.writeFileSync(`stills/${(+t).toFixed(2).padStart(5, "0")}.jpg`, await get(+t));
      console.log(t, Date.now() - s, "ms");
    }
  } else {
    const [f, to, file] = a;
    const ff = spawn(
      "ffmpeg",
      [
        "-v",
        "error",
        "-y",
        "-f",
        "image2pipe",
        "-c:v",
        "mjpeg",
        "-r",
        "30",
        "-i",
        "-",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "14",
        "-pix_fmt",
        "yuv420p",
        file,
      ],
      { stdio: ["pipe", "inherit", "inherit"] },
    );
    for (let i = +f; i < +to; i++) {
      if (!ff.stdin.write(await get(i / 30))) await new Promise((r) => ff.stdin.once("drain", r));
    }
    ff.stdin.end();
    await new Promise((r) => ff.on("close", r));
    console.log(file, "done");
  }
  await b.close();
  srv.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
