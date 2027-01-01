// transparent caption and button layer, one PNG per frame that differs from the one before
const { chromium } = require("playwright");
const fs = require("fs");
const FPS = 24;
const V = JSON.parse(fs.readFileSync("voice.json")),
  M = JSON.parse(fs.readFileSync("tm.json")),
  DUR = M.dur,
  SHOW = M.card,
  GO = M.press;
const L = {
  a: ["You only asked *a question*.", "So why did your *code change?*"],
  b: ["In Kloster AI Studio,", "*Ask means ask.*"],
  c: ["Attach a file,", "and *ask about it*."],
  d: ["You get *an answer*."],
  e: ["And *nothing changes*.", "Your code stays as it was."],
};
const C = [];
for (const [k, parts] of Object.entries(L)) {
  const w = parts.map((p) => p.replace(/[^a-z]/gi, "").length + 2 + (/[,:?!]/.test(p) ? 1 : 0)),
    s = w.reduce((a, b) => a + b),
    { t: t0, d, at } = V[k];
  let t = t0;
  parts.forEach((p, i) => {
    const e = at && at[i + 1] != null ? at[i + 1] : t + (d * w[i]) / s;
    C.push({ a: t, b: i == parts.length - 1 ? t0 + d + 0.25 : e, p });
    t = e;
  });
}
C[0].a = -0.3;
for (let i = 1; i < C.length; i++) C[i - 1].b = Math.min(C[i - 1].b, C[i].a);
fs.writeFileSync("cues.json", JSON.stringify(C.map((c) => [c.a, c.b, c.p])));
const html = `<style>*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;background:transparent;font-family:Inter;overflow:hidden;position:relative;color:#1A2350}
#c{position:absolute;left:60px;right:60px;top:150px;height:230px;display:flex;align-items:center;justify-content:center;text-align:center;font:800 70px/1.08 'Inter Display',Inter;letter-spacing:-.035em}
#c span{display:block;background:#fff;border-radius:44px;padding:26px 52px 32px;box-shadow:0 18px 60px rgba(50,70,150,.20);white-space:nowrap}
#c b,#tg b{color:#E8431F;font-weight:800}
#bs{position:absolute;left:90px;right:90px;top:372px;background:#fff;border-radius:48px;padding:40px 44px 44px;box-shadow:0 30px 90px rgba(40,60,150,.28)}
#top{display:flex;justify-content:space-between;align-items:center;font:600 36px/1 Inter;color:#5A648C}#top{font-size:52px!important;color:#1A2350!important;font-weight:800!important}.k{font:600 34px/1.35 Inter;color:#5A648C;margin:22px 0 30px}#site{font:800 58px/1.1 'Inter Display',Inter;letter-spacing:-.03em;color:#E8431F}#cmd i{font-style:normal;color:#E8431F}#risk{background:#FFE4DC;color:#D3330F;border-radius:30px;padding:14px 26px;font-weight:700}
#cmd{font:600 44px/1.3 'JetBrains Mono','DejaVu Sans Mono',monospace;letter-spacing:-.03em;margin:0 0 36px}
#row{display:flex;gap:22px}#row div{height:112px;border-radius:34px;font:700 40px/112px Inter;letter-spacing:-.02em;text-align:center;white-space:nowrap}
#no{flex:1;background:#1A2350;color:#fff}#yes{display:none;flex:1.35;background:#EDF0FA;color:#4A5480}
#rip{position:absolute;border-radius:50%;border:8px solid #E8431F}
#end{position:absolute;left:0;right:0;top:300px;text-align:center}#n{font:800 124px/1 'Inter Display',Inter;letter-spacing:-.045em}#tg{font:600 60px/1.25 'Inter Display',Inter;margin-top:40px;letter-spacing:-.025em}
#url{position:absolute;left:50%;top:1560px;padding:0 64px;height:128px;border-radius:64px;background:#1A2350;color:#fff;font:700 52px/128px Inter;white-space:nowrap;letter-spacing:-.02em}</style>
<div id=c></div><div id=rip></div><div id=bs><div id=top style="font-size:44px!important">Why does this test fail on Windows?</div><div class=k>Attached: parser.test.ts</div><div id=row><div id=no>Ask mode: changes nothing</div><div id=yes></div></div></div><div id=end><div id=n>Kloster AI Studio</div><div id=tg><div id=t1>AI suggests.</div><b id=t2>You decide.</b></div></div><div id=url>kloster-ai.com</div>`;
(async () => {
  const b = await chromium.launch(),
    p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.setContent(html);
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(
    ([C, V, SHOW, GO, E]) => {
      const $ = (i) => document.getElementById(i),
        cl = (x) => Math.max(0, Math.min(1, x)),
        sg = (t, a, d) => cl((t - a) / d),
        o3 = (x) => 1 - (1 - x) ** 3,
        bk = (x) => {
          const c = 1.6;
          return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
        };
      const r = $("no").getBoundingClientRect(),
        cx = r.x + r.width / 2,
        cy = r.y + r.height / 2;
      $("t2").style.display = "inline-block";
      window.draw = (t) => {
        const c = C.find((c) => t >= c.a && t < c.b),
          e = $("c");
        let key = "";
        if (c) {
          e.innerHTML = "<span>" + c.p.replace(/\*(.+?)\*/g, "<b>$1</b>") + "</span>";
          const k = o3(sg(t, c.a, 0.16));
          e.style.opacity = cl(k * 1.5);
          e.style.transform = `translateY(${(1 - k) * 24}px) scale(${0.94 + 0.06 * k})`;
          key += c.a + "|" + k;
        } else e.style.opacity = 0;
        const out = o3(sg(t, GO + 1.3, 0.2)),
          pr = Math.sin(Math.PI * sg(t, GO - 0.06, 0.26)),
          on = t >= SHOW;
        const i = on ? bk(sg(t, SHOW, 0.3)) : 0;
        $("bs").style.opacity = on ? cl(sg(t, SHOW, 0.12)) * (1 - out) : 0;
        $("bs").style.transform = `translateY(${(1 - i) * 70}px)`;
        $("no").style.transform = `scale(${1 - 0.08 * pr})`;
        $("no").style.background = t >= GO ? "#2F6BFF" : "#1A2350";
        $("no").textContent = t >= GO ? "Answered. Files changed: 0" : "Ask mode: changes nothing";
        $("yes").style.opacity = 1 - 0.65 * sg(t, GO, 0.12);
        const q = sg(t, GO, 0.5),
          z = 120 + 760 * o3(q);
        $("rip").style.cssText =
          `width:${z}px;height:${z}px;left:${cx - z / 2}px;top:${cy - z / 2}px;opacity:${q > 0 && q < 1 ? (1 - q) * 0.6 : 0}`;
        if (on && t < GO + 1.6) key += "#" + (t < SHOW + 0.35 || t > GO - 0.1 ? t : "h");
        const s = (id, a) => {
          const k = o3(sg(t, a, 0.4));
          $(id).style.opacity = k;
          $(id).style.transform =
            (id == "url" ? "translateX(-50%) " : "") + `translateY(${(1 - k) * 34}px)`;
          key += "/" + k;
        };
        s("n", V.s7.t - 0.05);
        s("t1", V.s8.t - 0.05);
        s("t2", V.s9.t - 0.05);
        s("url", E);
        return key;
      };
    },
    [C, V, SHOW, GO, V.s9.t + 0.55],
  );
  fs.rmSync("ov", { recursive: true, force: true });
  fs.mkdirSync("ov");
  let last = null,
    lf = "";
  for (let f = 0; f < Math.round(DUR * FPS); f++) {
    const k = await p.evaluate((t) => draw(t), f / FPS),
      n = `ov/${String(f).padStart(4, "0")}.png`;
    if (k === last) fs.linkSync(lf, n);
    else {
      await p.screenshot({ path: n, omitBackground: true });
      last = k;
      lf = n;
    }
  }
  await b.close();
  console.log("overlay ok");
})();
