// transparent subtitle and button layer, one PNG per frame that differs from the one before
const { chromium } = require("playwright");
const fs = require("fs");
const FPS = 24,
  DUR = 25.2;
const st = JSON.parse(fs.readFileSync("starts.json")),
  du = JSON.parse(fs.readFileSync("dur.json"));
const L = [
  ["n1", ["Ты попросил", "нейросеть поправить", "*одну* строчку"]],
  ["b1", ["— Сейчас сделаю!"], "bot"],
  ["b2", ["— Готово!"], "bot"],
  ["n2", ["*Знакомо?*"]],
  ["n3", ["*Клостер* работает иначе", "Сначала он", "*показывает* правку"]],
  ["k1", ["— Оставить?"], "klo"],
  ["n4", ["И по умолчанию", "*ничего* не меняет,", "пока ты не скажешь *«да»*"]],
];
const C = [];
for (const [k, parts, cls] of L) {
  const w = parts.map((p) => p.replace(/[^а-яё]/gi, "").length + 2),
    s = w.reduce((a, b) => a + b),
    d = du[k] - 0.1;
  let t = st[k];
  parts.forEach((p, i) => {
    const e = t + (d * w[i]) / s;
    C.push({ a: t, b: i == parts.length - 1 ? st[k] + du[k] + 0.12 : e, p, cls: cls || "" });
    t = e;
  });
}
const html = `<style>*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;background:transparent;font-family:Inter;overflow:hidden;position:relative}
#c{position:absolute;left:70px;right:70px;top:190px;height:230px;display:flex;align-items:center;justify-content:center;text-align:center;font:800 78px/1.12 'Inter Display',Inter;letter-spacing:-.025em;color:#fff;text-shadow:0 4px 30px rgba(8,12,50,.55)}
#c b{color:#FFE394;font-weight:800}#c.bot{color:#A6F4FF}#c.klo{color:#FFE394}
#btn{position:absolute;left:50%;top:1650px;padding:0 58px;height:124px;border-radius:62px;background:#fff;color:#1d2652;font:700 46px/124px Inter;letter-spacing:-.015em;box-shadow:0 18px 60px rgba(6,10,50,.45);white-space:nowrap}
#rip{position:absolute;left:540px;top:1712px;border-radius:50%;border:8px solid #fff}
#end{position:absolute;left:0;right:0;top:215px;text-align:center;color:#fff}#n{font:800 104px/1 'Inter Display',Inter;letter-spacing:-.035em}#tg{font:600 53px/1.2 Inter;margin-top:34px;letter-spacing:-.015em}#tg b{color:#FFE394;font-weight:700}
#url{position:absolute;left:50%;top:1600px;padding:0 54px;height:112px;border-radius:56px;background:#FFE394;color:#2A1B12;font:700 46px/112px Inter;white-space:nowrap;letter-spacing:-.01em}</style>
<div id=c></div><div id=rip></div><div id=btn>Принять изменение</div><div id=end><div id=n>Kloster AI Studio</div><div id=tg><span id=t1>ИИ предлагает.</span> <b id=t2>Решаешь ты.</b></div></div><div id=url>kloster-ai.com</div>`;
(async () => {
  const b = await chromium.launch(),
    p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.setContent(html);
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate((C) => {
    const $ = (i) => document.getElementById(i),
      cl = (x) => Math.max(0, Math.min(1, x)),
      sg = (t, a, d) => cl((t - a) / d),
      o3 = (x) => 1 - (1 - x) ** 3,
      bk = (x) => {
        const c = 1.6;
        return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
      };
    window.draw = (t) => {
      const c = C.find((c) => t >= c.a && t < c.b),
        e = $("c");
      let key = "";
      if (c) {
        e.className = c.cls;
        e.innerHTML = "<span>" + c.p.replace(/\*(.+?)\*/g, "<b>$1</b>") + "</span>";
        const k = o3(sg(t, c.a, 0.16)),
          q = 1 - sg(t, c.b - 0.06, 0.06);
        e.style.opacity = Math.min(cl(k * 1.4), q + 0.001);
        e.style.transform = `translateY(${(1 - k) * 26}px) scale(${0.95 + 0.05 * k})`;
        key += c.a + "|" + k + q;
      } else {
        e.style.opacity = 0;
      }
      const G = 17.3,
        i = t >= 13.0 ? bk(sg(t, 13.0, 0.3)) : 0,
        out = o3(sg(t, G + 0.35, 0.25)),
        pr = Math.sin(Math.PI * sg(t, G - 0.06, 0.28)),
        B = $("btn");
      B.style.opacity = t < 13 ? 0 : cl(sg(t, 13, 0.12)) * (1 - out);
      B.style.transform = `translateX(-50%) scale(${(0.7 + 0.3 * i) * (1 - 0.09 * pr) * (1 + 0.018 * Math.sin((t - 13) * 5) * (t < G ? 1 : 0))})`;
      if (t >= G) {
        B.style.background = "#2F7BFF";
        B.style.color = "#fff";
      } else {
        B.style.background = "#fff";
        B.style.color = "#1d2652";
      }
      const r = sg(t, G, 0.5),
        R = $("rip"),
        z = 120 + 760 * o3(r);
      R.style.cssText += `;width:${z}px;height:${z}px;margin:${-z / 2}px 0 0 ${-z / 2}px;opacity:${r > 0 && r < 1 ? (1 - r) * 0.7 : 0}`;
      if (t >= 13 && t < G + 0.7) key += "#" + t;
      const s = (id, a) => {
        const k = o3(sg(t, a, 0.4));
        $(id).style.opacity = k;
        if (id != "url") {
          $(id).style.display = id == "t1" || id == "t2" ? "inline-block" : "";
          $(id).style.transform = `translateY(${(1 - k) * 34}px)`;
        } else $(id).style.transform = `translate(-50%,${(1 - k) * 30}px)`;
        key += k > 0 ? k : "";
      };
      s("n", 18.62);
      s("t1", 20.85);
      s("t2", 22.95);
      s("url", 23.5);
      return key;
    };
  }, C);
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
