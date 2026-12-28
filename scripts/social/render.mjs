// Renders a short vertical video from real pictures of the app.
// node scripts/social/render.mjs <clip.json> <output.mp4>   (needs Playwright and ffmpeg)
// Paths inside the clip file are relative to that file. Audio files stay out of git: their licence
// allows use in a video, not sharing them on their own.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const [clipPath, output] = process.argv.slice(2);
if (!clipPath || !output) throw new Error("Usage: render.mjs <clip.json> <output.mp4>");

const FPS = 30;
const clip = { height: 1920, ...JSON.parse(readFileSync(clipPath, "utf8")) };
const file = (path) => resolve(dirname(resolve(clipPath)), path);
const url = (path) => path && pathToFileURL(file(path)).href;
const length = Math.max(...clip.scenes.map((scene) => scene.end));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: clip.height } });
await page.goto(
  pathToFileURL(resolve(dirname(fileURLToPath(import.meta.url)), clip.template ?? "clip.html"))
    .href,
);
await page.evaluate((data) => window.load(data), {
  ...clip,
  mark: url(clip.mark),
  scenes: clip.scenes.map((scene) => ({
    ...scene,
    image: url(scene.image),
    imageAfter: url(scene.imageAfter),
  })),
});

const sounds = clip.sounds ?? [];
// A moment without music before the turn of a story.
const pause = clip.music.pause
  ? `,volume=0:enable='between(t,${clip.music.pause[0]},${clip.music.pause[1]})'`
  : "";
const filters = sounds.map(
  (sound, index) =>
    `[${index + 2}:a]aresample=48000,volume=${sound.volume},adelay=${Math.round(sound.at * 1000)}:all=1[s${index}]`,
);
filters.push(
  `[1:a]aresample=48000,atrim=0:${length},volume=${clip.music.volume}${pause},afade=t=in:d=0.3,afade=t=out:st=${length - 1.5}:d=1.5[m]`,
  `[m]${sounds.map((_, index) => `[s${index}]`).join("")}amix=inputs=${sounds.length + 1}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,alimiter=limit=0.8:level=false[a]`,
);
const ffmpeg = spawn(
  "ffmpeg",
  // prettier-ignore
  ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    "-ss", String(clip.music.from ?? 0), "-i", file(clip.music.file),
    ...sounds.flatMap((sound) => ["-i", file(sound.file)]),
    "-filter_complex", filters.join(";"), "-map", "0:v", "-map", "[a]", "-t", String(length),
    "-vf", "scale=in_range=full:out_range=tv,format=yuv420p", "-c:v", "libx264", "-crf", "18",
    "-preset", "medium", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", output],
  { stdio: ["pipe", "inherit", "inherit"] },
);
const closed = once(ffmpeg, "close");
for (let frame = 0; frame < length * FPS; frame++) {
  await page.evaluate((time) => window.seek(time), frame / FPS);
  const picture = await page.screenshot({ type: "jpeg", quality: 95 });
  if (!ffmpeg.stdin.write(picture)) await once(ffmpeg.stdin, "drain");
}
ffmpeg.stdin.end();
const [code] = await closed;
await browser.close();
if (code !== 0) throw new Error(`ffmpeg stopped with code ${code}`);
