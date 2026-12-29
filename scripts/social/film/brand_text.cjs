const { chromium } = require("playwright"),
  fs = require("fs");
(async () => {
  const b = await chromium.launch();
  for (const [k, w, h, css] of [
    ["yt", 2560, 1440, "left:540px;top:600px;--s:86px"],
    ["x", 1500, 500, "left:380px;top:130px;--s:62px"],
  ]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    const img = fs.readFileSync(k + "_raw.png").toString("base64");
    await p.setContent(
      `<style>body{margin:0;width:${w}px;height:${h}px;background:url(data:image/png;base64,${img}) 0 0/100% 100%;font-family:Inter}div{position:absolute;${css};color:#1A2350;letter-spacing:-.045em;line-height:1.12;font-weight:800;font-size:var(--s)}p{margin:.35em 0 0;font-size:.47em;font-weight:600;letter-spacing:-.02em}b{color:#E8431F}span{display:inline-block;margin-top:.7em;background:#1A2350;color:#fff;border-radius:2em;padding:.4em 1em;font-size:.32em;letter-spacing:-.01em;font-weight:600}</style><div>Kloster AI Studio<p>Нейросеть предлагает. <b>Решаете вы.</b></p><span>kloster-ai.com</span></div>`,
    );
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: k + ".png" });
  }
  await b.close();
})();
