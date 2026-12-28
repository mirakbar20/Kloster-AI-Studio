// transparent caption and button layer, one PNG per frame that differs from the one before
const { chromium } = require("playwright");
const fs = require("fs");
const FPS = 24;
const V = JSON.parse(fs.readFileSync("voice.json")),
  M = JSON.parse(fs.readFileSync("tm.json")),
  DUR = M.dur,
  SHOW = M.buttons,
  GO = M.go;
const L = {
  s1: ["Вы попросили", "нейросеть поправить", "*одну строчку*"],
  s2: ["А она сломала", "*весь проект!*"],
  s3: ["*Знакомо?*"],
  s4: ["В *Kloster AI Studio*", "всё иначе"],
  s5: ["Сначала вы", "*видите правку*"],
  s6: ["И только потом", "*решаете*:", "принять или нет"],
};
const C = [];
for (const [k, parts] of Object.entries(L)) {
  const w = parts.map((p) =>
      k == "s4" && p.includes("K") ? 17 : p.replace(/[^а-яё]/gi, "").length + 2,
    ),
    s = w.reduce((a, b) => a + b),
    { t: t0, d } = V[k];
  let t = t0;
  parts.forEach((p, i) => {
    const e = t + (d * w[i]) / s;
    C.push({ a: t, b: i == parts.length - 1 ? t0 + d + 0.25 : e, p });
    t = e;
  });
}
C[0].a = -0.3;
for (let i = 1; i < C.length; i++) C[i - 1].b = Math.min(C[i - 1].b, C[i].a);
const html = `<style>*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;background:transparent;font-family:Inter;overflow:hidden;position:relative;color:#1A2350}
#c{position:absolute;left:60px;right:60px;top:190px;height:230px;display:flex;align-items:center;justify-content:center;text-align:center;font:800 86px/1.08 'Inter Display',Inter;letter-spacing:-.035em}
#c span{display:block;background:#fff;border-radius:44px;padding:26px 52px 32px;box-shadow:0 18px 60px rgba(50,70,150,.20);white-space:nowrap}
#c b,#tg b{color:#E8431F;font-weight:800}
#bs{position:absolute;left:0;right:0;top:1500px;display:flex;gap:26px;justify-content:center}
#bs div{height:128px;border-radius:64px;font:700 44px/128px Inter;letter-spacing:-.02em;white-space:nowrap}
#no{padding:0 50px;background:#fff;color:#4A5480;box-shadow:0 14px 44px rgba(60,80,160,.22)}#yes{padding:0 56px;background:#2F5BFF;color:#fff;box-shadow:0 18px 54px rgba(47,91,255,.42)}
#rip{position:absolute;border-radius:50%;border:8px solid #2F5BFF}
#end{position:absolute;left:0;right:0;top:300px;text-align:center}#n{font:800 124px/1 'Inter Display',Inter;letter-spacing:-.045em}#tg{font:600 60px/1.25 'Inter Display',Inter;margin-top:40px;letter-spacing:-.025em}
#url{position:absolute;left:50%;top:1560px;padding:0 64px;height:128px;border-radius:64px;background:#1A2350;color:#fff;font:700 52px/128px Inter;white-space:nowrap;letter-spacing:-.02em}</style>
<div id=c></div><div id=rip></div><div id=bs><div id=no>Отклонить</div><div id=yes>Принять изменение</div></div><div id=end><div id=n>Kloster AI Studio</div><div id=tg><div id=t1>Нейросеть предлагает.</div><b id=t2>Решаете вы.</b></div></div><div id=url>kloster-ai.com</div>`;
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
      const r = $("yes").getBoundingClientRect(),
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
        const out = o3(sg(t, GO + 0.3, 0.2)),
          pr = Math.sin(Math.PI * sg(t, GO - 0.06, 0.26)),
          on = t >= SHOW;
        const i = on ? bk(sg(t, SHOW, 0.3)) : 0;
        $("bs").style.opacity = on ? cl(sg(t, SHOW, 0.12)) * (1 - out) : 0;
        $("bs").style.transform = `translateY(${(1 - i) * 70}px)`;
        $("yes").style.transform = `scale(${1 - 0.08 * pr})`;
        $("no").style.opacity = 1 - 0.65 * sg(t, GO, 0.12);
        const q = sg(t, GO, 0.5),
          z = 120 + 760 * o3(q);
        $("rip").style.cssText =
          `width:${z}px;height:${z}px;left:${cx - z / 2}px;top:${cy - z / 2}px;opacity:${q > 0 && q < 1 ? (1 - q) * 0.6 : 0}`;
        if (on && t < GO + 0.6) key += "#" + (t < SHOW + 0.35 || t > GO - 0.1 ? t : "h");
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
