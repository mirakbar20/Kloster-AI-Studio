import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const W = 1080,
  H = 1920;
const q = new URLSearchParams(location.search);
const S = +(q.get("s") || 1);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W * S, H * S, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
const out = document.createElement("canvas");
out.width = W * S;
out.height = H * S;
document.body.appendChild(out);
const ctx = out.getContext("2d");

const scene = new THREE.Scene();
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;
scene.background = new THREE.Color("#2b2238");
const camera = new THREE.PerspectiveCamera(38, W / H, 0.05, 60);

// ---------- helpers
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (k) => k * k * (3 - 2 * k);
const outBack = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
const outCubic = (k) => 1 - Math.pow(1 - k, 3);
const rnd = (i) => {
  const x = Math.sin(i * 127.1 + 3.7) * 43758.5453;
  return x - Math.floor(x);
};
const BLUE = new THREE.Color("#1467ff");
const mat = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55, ...o });
const paintable = [];
function pmat(c, o) {
  const m = mat(c, o);
  m.userData.base = new THREE.Color(c);
  m.userData.r = m.roughness;
  paintable.push(m);
  return m;
}
function setBlue(m, k) {
  m.color.copy(m.userData.base).lerp(BLUE, k);
  m.roughness = lerp(m.userData.r, 0.22, k);
  m.clearcoat = k;
}
function mesh(g, m, p, parent) {
  const o = new THREE.Mesh(g, m);
  if (p) o.position.set(...p);
  o.castShadow = o.receiveShadow = true;
  (parent || scene).add(o);
  return o;
}
const sph = (r, a = 40, b = 28) => new THREE.SphereGeometry(r, a, b);
const box = (x, y, z, r = 0.04) => new RoundedBoxGeometry(x, y, z, 5, r);
const cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 36);
const UP = new THREE.Vector3(0, 1, 0);
function limb(r, m, parent) {
  const o = mesh(new THREE.CapsuleGeometry(r, 1, 8, 20), m, null, parent);
  o.userData.r = r;
  return o;
}
function setLimb(o, a, b) {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A),
    l = d.length();
  o.position.copy(A).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(UP, d.normalize());
  o.scale.set(1, Math.max(l, 0.01) / (1 + o.userData.r), 1);
}
function tex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- light
scene.add(new THREE.HemisphereLight("#ffe2c4", "#4a3a6c", 0.6));
const key = new THREE.DirectionalLight("#ffd9ab", 2.6);
key.position.set(-2.6, 5.2, 4.2);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4.5, bottom: -2, near: 0.5, far: 14 });
key.shadow.radius = 7;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
key.target.position.set(0.4, 1, 0);
scene.add(key, key.target);
const rim = new THREE.DirectionalLight("#7fa8ff", 1.1);
rim.position.set(4, 3.4, -1.2);
scene.add(rim);

// ---------- room
const wallM = mat("#e08a52", { roughness: 0.95 });
mesh(new THREE.BoxGeometry(12, 6, 0.1), wallM, [0.5, 3, -1.85]);
mesh(new THREE.BoxGeometry(12, 0.1, 8), mat("#b9764a", { roughness: 0.7 }), [0.5, -0.05, 1]);
for (let i = 0; i < 12; i++)
  mesh(new THREE.BoxGeometry(12, 0.004, 0.015), mat("#8f5632"), [0.5, 0.002, -1.6 + i * 0.42]);
mesh(box(12, 0.16, 0.06, 0.02), mat("#fff1df"), [0.5, 0.08, -1.77]);
mesh(cyl(1.25, 1.25, 0.03), mat("#3fa796", { roughness: 0.95 }), [0.1, 0.02, 0.5]);
// window
const winG = new THREE.Group();
scene.add(winG);
winG.position.set(-0.85, 2.5, -1.73);
const winM = pmat("#fff4e4");
mesh(
  new THREE.PlaneGeometry(1, 1.15),
  new THREE.MeshBasicMaterial({
    map: tex(256, 300, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#1b2350");
      g.addColorStop(1, "#5a4a92");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff4c8";
      c.beginPath();
      c.arc(180, 80, 30, 0, 7);
      c.fill();
      for (let i = 0; i < 26; i++) {
        c.globalAlpha = 0.4 + rnd(i) * 0.6;
        c.fillRect(rnd(i + 50) * w, rnd(i + 90) * h * 0.7, 3, 3);
      }
      c.globalAlpha = 1;
      c.fillStyle = "#171b38";
      for (let i = 0; i < 7; i++) c.fillRect(i * 38, h - 40 - rnd(i + 5) * 60, 36, 120);
      c.fillStyle = "#ffd27a";
      for (let i = 0; i < 18; i++)
        c.fillRect(8 + rnd(i + 200) * 240, h - 60 + rnd(i + 300) * 50, 6, 8);
    }),
  }),
  [0, 0, 0.01],
  winG,
).castShadow = false;
for (const [x, y, w, h] of [
  [0, 0.6, 1.16, 0.09],
  [0, -0.6, 1.16, 0.09],
  [-0.53, 0, 0.09, 1.2],
  [0.53, 0, 0.09, 1.2],
  [0, 0, 0.05, 1.15],
  [0, 0, 1.05, 0.05],
])
  mesh(box(w, h, 0.09, 0.02), winM, [x, y, 0.03], winG);
// shelf and plant
const shelfM = pmat("#8c5a3a");
mesh(box(1.0, 0.07, 0.3, 0.02), shelfM, [0.75, 2.62, -1.62]);
const bookMs = ["#e4572e", "#ffc145", "#4b9c78", "#c86bfa", "#fff1df"].map((c) => pmat(c));
bookMs.forEach((m, i) => {
  const h = 0.3 + rnd(i) * 0.12;
  const b = mesh(box(0.08, h, 0.2, 0.012), m, [0.36 + i * 0.095, 2.655 + h / 2, -1.62]);
  if (i === 4) {
    b.rotation.z = -0.25;
    b.position.x += 0.05;
  }
});
const potM = pmat("#e07a4f");
mesh(cyl(0.11, 0.08, 0.17), potM, [1.08, 2.74, -1.6]);
const leafM = pmat("#4fae62");
for (let i = 0; i < 9; i++) {
  const l = mesh(sph(0.1, 16, 12), leafM, [
    1.08 + Math.cos(i * 2.4) * 0.09,
    2.92 + rnd(i) * 0.12,
    -1.6 + Math.sin(i * 2.4) * 0.07,
  ]);
  l.scale.set(0.5, 1.25, 0.3);
  l.rotation.set(Math.sin(i) * 0.5, i, Math.cos(i * 2.4) * -0.7);
}
// fridge
const fridge = new THREE.Group();
scene.add(fridge);
fridge.position.set(2.15, 0, -1.2);
const frM = pmat("#f4f1ea", { roughness: 0.3 }),
  frH = pmat("#b9bcc6", { metalness: 0.6, roughness: 0.3 });
mesh(box(1.05, 2.35, 0.85, 0.1), frM, [0, 1.2, 0], fridge);
mesh(box(1.0, 0.02, 0.02, 0.005), mat("#bdb8ad"), [0, 1.55, 0.425], fridge);
mesh(box(0.06, 0.4, 0.07, 0.025), frH, [-0.38, 1.85, 0.46], fridge);
mesh(box(0.06, 0.6, 0.07, 0.025), frH, [-0.38, 1.1, 0.46], fridge);
[
  ["#ff6b4a", 0.15, 1.95],
  ["#ffc145", 0.28, 1.86],
  ["#4b9c78", 0.05, 1.8],
].forEach(([c, x, y]) => mesh(box(0.09, 0.09, 0.03, 0.012), mat(c), [x, y, 0.44], fridge));
// desk
const DY = 0.86;
const deskM = pmat("#a9673d", { roughness: 0.5 });
mesh(box(1.85, 0.09, 0.86, 0.035), deskM, [0.5, DY - 0.045, 0]);
for (const [x, z] of [
  [-0.33, 0.33],
  [1.33, 0.33],
  [-0.33, -0.33],
  [1.33, -0.33],
])
  mesh(cyl(0.045, 0.03, DY - 0.08), deskM, [x, (DY - 0.08) / 2, z]);
// lamp
const lampM = pmat("#ff6b4a");
const lampG = new THREE.Group();
scene.add(lampG);
lampG.position.set(1.2, DY, -0.22);
mesh(cyl(0.12, 0.14, 0.035), lampM, [0, 0.02, 0], lampG);
setLimb(limb(0.018, lampM, lampG), [0, 0.03, 0], [0.09, 0.36, 0]);
setLimb(limb(0.018, lampM, lampG), [0.09, 0.36, 0], [-0.08, 0.62, 0.02]);
const shade = mesh(
  new THREE.CylinderGeometry(0.05, 0.15, 0.17, 36, 1, true),
  lampM,
  [-0.12, 0.6, 0.04],
  lampG,
);
lampM.side = THREE.DoubleSide;
shade.rotation.z = -0.5;
const bulbM = new THREE.MeshBasicMaterial({ color: "#fff0b8" });
mesh(sph(0.055), bulbM, [-0.14, 0.565, 0.05], lampG).castShadow = false;
const lampL = new THREE.PointLight("#ffcf87", 1.3, 3, 1.8);
lampL.position.set(1.0, DY + 0.45, 0.05);
scene.add(lampL);
// mug
const mugM = pmat("#ffc145");
const mug = new THREE.Group();
scene.add(mug);
mug.position.set(-0.3, DY, 0.25);
mesh(cyl(0.065, 0.06, 0.14), mugM, [0, 0.07, 0], mug);
const mh = mesh(new THREE.TorusGeometry(0.04, 0.013, 12, 24), mugM, [-0.07, 0.07, 0], mug);
mh.castShadow = true;
mesh(cyl(0.055, 0.055, 0.005), mat("#4a2a18"), [0, 0.139, 0], mug);
// laptop
const lap = new THREE.Group();
scene.add(lap);
lap.position.set(0.12, DY, 0.05);
lap.rotation.y = 0.06;
const lapM = pmat("#8f96a8", { metalness: 0.5, roughness: 0.35 });
mesh(box(0.66, 0.025, 0.42, 0.012), lapM, [0, 0.013, 0.1], lap);
mesh(box(0.56, 0.006, 0.2, 0.003), mat("#2a2f3d"), [0, 0.028, 0.06], lap);
const lid = new THREE.Group();
lap.add(lid);
lid.position.set(0, 0.025, -0.1);
lid.rotation.x = -0.22;
mesh(box(0.66, 0.44, 0.022, 0.012), lapM, [0, 0.22, 0], lid);
const roundR = (c, x, y, w, h, r) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
};
const page = (btn, extra) =>
  tex(780, 510, (c, w, h) => {
    c.fillStyle = "#fbf7f0";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#2b3140";
    c.fillRect(0, 0, w, 56);
    ["#ff6b4a", "#ffc145", "#4fae62"].forEach((k, i) => {
      c.fillStyle = k;
      c.beginPath();
      c.arc(34 + i * 32, 28, 10, 0, 7);
      c.fill();
    });
    c.fillStyle = "#2b3140";
    roundR(c, 70, 110, 420, 34, 10);
    c.fill();
    c.fillStyle = "#d9d0c2";
    [180, 220, 260].forEach((y, i) => {
      roundR(c, 70, y, 640 - i * 120, 20, 8);
      c.fill();
    });
    c.fillStyle = btn;
    roundR(c, 250, 340, 280, 96, 30);
    c.fill();
    c.fillStyle = "#fff";
    c.font = "800 46px Inter";
    c.textAlign = "center";
    c.fillText("Купить", 390, 405);
    if (extra) extra(c, w, h);
  });
const tGrey = page("#b9b3a8"),
  tBlue = page("#1467ff");
const tErr = tex(780, 510, (c, w, h) => {
  c.fillStyle = "#d7263d";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.font = "900 200px Inter";
  c.fillText("✕", w / 2, 230);
  c.font = "900 72px Inter";
  c.fillText("ВСЁ СЛОМАНО", w / 2, 360);
  c.font = "600 34px Inter";
  c.fillText("изменено файлов: 214", w / 2, 430);
});
const scrM = new THREE.MeshBasicMaterial({ map: tGrey, toneMapped: false });
mesh(new THREE.PlaneGeometry(0.61, 0.395), scrM, [0, 0.222, 0.0125], lid).castShadow = false;

// ---------- paint on the wall: strips and drips
const paintM = mat(BLUE, { roughness: 0.2, clearcoat: 1 }),
  wallP = mat("#0f5bf5", { roughness: 0.5, envMapIntensity: 0.5 });
const strokes = [];
[
  [-2.3, 3.6, 3.3],
  [-2.3, 3.6, 2.86],
  [-2.3, 3.6, 2.42],
  [-2.3, 3.6, 1.98],
  [-2.3, 3.6, 1.54],
  [-2.3, 3.6, 1.1],
  [-2.3, 3.6, 0.66],
].forEach(([a, b, y], i) => {
  const g = new THREE.Group();
  scene.add(g);
  const m = mesh(box(1, 0.47, 0.03, 0.014), wallP, [0.5, 0, 0], g);
  m.castShadow = false;
  g.position.set(i % 2 ? b : a, y, -1.785);
  const drips = [];
  for (let d = 0; d < 9; d++) {
    const o = mesh(new THREE.CapsuleGeometry(0.03 + rnd(d + i * 9) * 0.02, 0.2, 8, 14), wallP, [
      a + ((b - a) * (d + rnd(i * 13 + d))) / 9,
      y,
      -1.782,
    ]);
    o.castShadow = false;
    drips.push(o);
  }
  strokes.push({ g, a, b, y, dir: i % 2 ? -1 : 1, drips });
});
function setStroke(i, k, t0, t, kn = 0) {
  const s = strokes[i],
    l = (s.b - s.a) * k;
  s.g.visible = k > 0.002;
  s.g.scale.x = Math.max(l, 0.001) * s.dir;
  s.drips.forEach((d, j) => {
    const at = s.dir > 0 ? d.position.x - s.a : s.b - d.position.x;
    const an = s.dir > 0 ? s.b - d.position.x : d.position.x - s.a;
    d.visible = at < l && an > (s.b - s.a) * kn;
    const len = (0.12 + rnd(j + i * 7) * 0.3) * clamp((t - t0) * 0.6);
    d.scale.y = Math.max(len / 0.28, 0.1);
    d.position.y = s.y - 0.2 - len / 2;
  });
}
// puddle
const pud = mesh(cyl(0.62, 0.62, 0.02), paintM, [-0.5, 0.045, 0.85]);
pud.scale.set(1.2, 1, 0.7);

// ---------- eyes
function eye(r, parent, p, iris = "#20180f") {
  const g = new THREE.Group();
  parent.add(g);
  g.position.set(...p);
  const white = mesh(sph(r), mat("#ffffff", { roughness: 0.15, clearcoat: 1 }), null, g);
  white.castShadow = false;
  const pu = new THREE.Group();
  g.add(pu);
  const d = mesh(sph(r * 0.52), mat(iris, { roughness: 0.1, clearcoat: 1 }), [0, 0, r * 0.9], pu);
  const hl = mesh(
    sph(r * 0.15),
    new THREE.MeshBasicMaterial({ color: "#fff" }),
    [-r * 0.16, r * 0.2, r * 1.06],
    pu,
  );
  d.castShadow = hl.castShadow = false;
  return {
    g,
    set(lx, ly, pup = 1, open = 1) {
      pu.rotation.set(-ly, lx, 0);
      d.scale.set(pup, pup, 0.36);
      hl.scale.setScalar(Math.max(0.55, pup));
      hl.position.set(-r * 0.16 * pup, r * 0.2 * pup, r * 1.07);
      g.scale.y = Math.max(0.06, open);
    },
  };
}
const blink = (t, o = 0) => {
  const p = (t + o) % 2.9;
  return p < 0.14 ? Math.abs(p - 0.07) / 0.07 : 1;
};

// ---------- cat
const cat = new THREE.Group();
scene.add(cat);
const furM = pmat("#f39a3d", { roughness: 0.7 }),
  bellyM = pmat("#ffe9cf", { roughness: 0.7 });
const cb = mesh(sph(0.2), furM, [0, 0.2, 0], cat);
cb.scale.set(0.92, 1.08, 0.88);
const cbe = mesh(sph(0.15), bellyM, [0, 0.17, 0.075], cat);
cbe.scale.set(0.8, 1, 0.8);
for (const s of [-1, 1]) {
  mesh(sph(0.058), furM, [s * 0.075, 0.045, 0.17], cat).scale.set(1, 0.75, 1.3);
  mesh(sph(0.09), furM, [s * 0.15, 0.08, 0.02], cat).scale.set(0.8, 1, 1.3);
}
const ch = new THREE.Group();
cat.add(ch);
ch.position.set(0, 0.5, 0.03);
mesh(sph(0.205), furM, null, ch).scale.set(1.12, 0.92, 0.95);
const ears = [-1, 1].map((s) => {
  const g = new THREE.Group();
  ch.add(g);
  g.position.set(s * 0.135, 0.13, 0);
  g.rotation.z = -s * 0.32;
  const e = mesh(new THREE.ConeGeometry(0.08, 0.17, 28), furM, [0, 0.055, 0], g);
  e.scale.z = 0.6;
  const n = mesh(new THREE.ConeGeometry(0.047, 0.11, 24), bellyM, [0, 0.045, 0.027], g);
  n.scale.z = 0.5;
  return g;
});
for (const s of [-1, 1])
  mesh(sph(0.06), bellyM, [s * 0.042, -0.068, 0.168], ch).scale.set(1, 0.78, 0.8);
mesh(sph(0.021), mat("#ff8fa3", { roughness: 0.2 }), [0, -0.034, 0.222], ch).scale.set(
  1.3,
  0.85,
  0.8,
);
const cMouth = mesh(sph(0.03), mat("#5a1420"), [0, -0.118, 0.185], ch);
const cEyes = [eye(0.083, ch, [-0.088, 0.03, 0.135]), eye(0.083, ch, [0.088, 0.03, 0.135])];
const wM = mat("#fff");
for (const s of [-1, 1])
  for (let i = -1; i < 2; i++)
    setLimb(
      limb(0.0028, wM, ch),
      [s * 0.08, -0.07 + i * 0.012, 0.19],
      [s * 0.27, -0.06 + i * 0.05, 0.16],
    );
const tail = [];
for (let i = 0; i < 34; i++) tail.push(mesh(sph(0.045 - i * 0.0004, 18, 14), furM, null, cat));
const cDrips = [];
for (let i = 0; i < 7; i++) {
  const d = mesh(new THREE.CapsuleGeometry(0.014, 0.05, 6, 12), paintM, null, ch);
  cDrips.push(d);
}
const drop = mesh(sph(0.02), paintM, null, scene);
const catM = [furM, bellyM];
function poseCat(t, o) {
  cat.position.set(...o.p);
  cat.rotation.set(0, o.ry || 0, 0);
  cat.scale.setScalar(o.s || 1);
  ch.rotation.set(o.hx || 0, o.hy || 0, o.hz || 0);
  cEyes.forEach((e, i) => e.set(o.lx || 0, o.ly || 0, o.pup ?? 1, (o.open ?? 1) * blink(t, 0.4)));
  ears.forEach((e, i) => {
    e.rotation.x = o.ears || 0;
    e.rotation.z =
      (i ? -1 : 1) * (0.32 + (o.ears || 0) * 0.5) +
      (i && t % 1.7 < 0.16 ? Math.sin(t * 60) * 0.12 : 0);
  });
  tail.forEach((b, i) => {
    const k = i / 33;
    b.position.set(0.14 + Math.sin(k * 2.2) * 0.2, 0.07 + k * 0.33, -0.1 - Math.sin(k * 3) * 0.05);
    b.position.x += Math.sin(t * 3 - k * 2.5) * 0.05 * k;
  });
  cMouth.scale.set(1, 0.2 + (o.mouth || 0) * 1.3, 0.6);
  const k = o.blue ?? 1;
  catM.forEach((m) => setBlue(m, k));
  cDrips.forEach((d, i) => {
    const a = (i / 7) * Math.PI * 1.25 - 0.35 + 0.12,
      x = Math.cos(a) * 0.19,
      l = 0.03 + (Math.sin(t * 0.9 + i * 1.7) * 0.5 + 0.5) * 0.07;
    d.visible = k > 0.5 && i % 2 === 0;
    d.scale.set(1, 0.5 + l * 12, 1);
    d.position.set(x, -0.1 - l / 2, 0.13 - Math.abs(x) * 0.35);
  });
}

// ---------- Timur
const tim = new THREE.Group();
scene.add(tim);
const skin = mat("#f0b48a", { roughness: 0.6 }),
  hood = mat("#2f9e62", { roughness: 0.85 }),
  hoodD = mat("#23794b", { roughness: 0.85 }),
  jeans = mat("#3b4a78", { roughness: 0.9 }),
  hairM = mat("#2a1a14", { roughness: 0.7 }),
  shoe = mat("#fff3e2");
const torso = new THREE.Group();
tim.add(torso);
const tb = mesh(new THREE.CapsuleGeometry(0.235, 0.3, 12, 32), hood, [0, 0.86, 0], torso);
tb.scale.set(1.05, 1, 0.85);
mesh(new THREE.TorusGeometry(0.17, 0.065, 16, 36), hoodD, [0, 1.17, -0.01], torso).rotation.x =
  Math.PI / 2 + 0.18;
const pk = mesh(box(0.27, 0.15, 0.05, 0.03), hoodD, [0, 0.76, 0.19], torso);
pk.rotation.x = -0.05;
for (const s of [-1, 1])
  setLimb(limb(0.009, shoe, torso), [s * 0.055, 1.12, 0.175], [s * 0.065, 0.98, 0.215]);
const head = new THREE.Group();
torso.add(head);
head.position.set(0, 1.5, 0);
const hd = mesh(sph(0.31), skin, null, head);
hd.scale.set(1, 1.02, 0.95);
for (const s of [-1, 1]) mesh(sph(0.068), skin, [s * 0.31, -0.02, 0], head).scale.set(0.6, 1, 0.8);
mesh(sph(0.05), mat("#e79c74"), [0, -0.035, 0.31], head).scale.set(1, 0.9, 0.9);
for (let i = 0; i < 46; i++) {
  const a = i * 2.399,
    k = i / 46,
    y = 0.31 - k * 0.27,
    r = Math.sqrt(Math.max(0, 0.1 - y * y)) * 1.02;
  const z = Math.sin(a) * r,
    x = Math.cos(a) * r;
  if (z > 0.14 && y < 0.17) continue;
  const h = mesh(sph(0.095, 14, 10), hairM, [x, y + 0.03, z - 0.025], head);
  h.scale.set(0.7, 1.3 + rnd(i) * 0.5, 0.7);
  h.lookAt(new THREE.Vector3(x * 4, y * 4 + 1.8, z * 4));
  h.rotateX(Math.PI / 2 + (rnd(i + 9) - 0.5) * 0.9);
}
for (let i = 0; i < 5; i++) {
  const h = mesh(
    sph(0.07, 14, 10),
    hairM,
    [-0.15 + i * 0.075, 0.235 - Math.abs(i - 2) * 0.012, 0.2],
    head,
  );
  h.scale.set(0.75, 1.35, 0.6);
  h.rotation.set(-0.5, 0, 0.75 - i * 0.24);
}
const tEyes = [
  eye(0.092, head, [-0.112, 0.03, 0.225], "#3a2414"),
  eye(0.092, head, [0.112, 0.03, 0.225], "#3a2414"),
];
const brows = [-1, 1].map((s) =>
  mesh(new THREE.CapsuleGeometry(0.018, 0.1, 6, 12), hairM, [s * 0.115, 0.165, 0.292], head),
);
const mouthM = mat("#6b1a22", { roughness: 0.4 });
const tMouth = mesh(sph(0.075), mouthM, [0, -0.155, 0.255], head);
const tTeeth = mesh(box(0.085, 0.022, 0.02, 0.008), mat("#fff"), [0, -0.12, 0.3], head);
const smile = mesh(
  new THREE.TorusGeometry(0.075, 0.013, 10, 24, Math.PI),
  mouthM,
  [0, -0.115, 0.292],
  head,
);
smile.rotation.z = Math.PI;
const armU = [0, 1].map(() => limb(0.07, hood, torso)),
  armL = [0, 1].map(() => limb(0.062, hood, torso)),
  hands = [0, 1].map(() => mesh(sph(0.075), skin, null, torso));
const legs = [0, 1].map(() => limb(0.085, jeans, tim)),
  shoes = [0, 1].map(() => {
    const s = mesh(sph(0.11), shoe, null, tim);
    s.scale.set(0.85, 0.6, 1.35);
    return s;
  });
function poseTim(t, o) {
  tim.position.set(...o.p);
  tim.rotation.set(0, o.ry || 0, o.rz || 0);
  tim.position.y += o.y || 0;
  torso.rotation.set(o.bx || 0, 0, o.bz || 0);
  const br = Math.sin(t * 3) * 0.006;
  torso.position.y = br;
  head.rotation.set(o.hx || 0, o.hy || 0, o.hz || 0);
  tEyes.forEach((e) => e.set(o.lx || 0, o.ly || 0, o.pup ?? 1, (o.open ?? 1) * blink(t)));
  const an = o.angry || 0;
  brows.forEach((b, i) => {
    const s = i ? 1 : -1;
    b.rotation.z = Math.PI / 2 + s * (an * 0.5 - (o.sad || 0) * 0.4);
    b.position.y = 0.165 + (o.brow || 0) * 0.05 - an * 0.012;
  });
  const m = o.mouth || 0;
  tMouth.visible = tTeeth.visible = m > 0.06;
  smile.visible = !tMouth.visible;
  smile.rotation.z = o.happy ? Math.PI : 0;
  smile.position.y = o.happy ? -0.115 : -0.185;
  tMouth.scale.set(0.8 + (o.wide || 0) * 0.5, 0.2 + m * 1.05, 0.55);
  tTeeth.position.y = -0.155 + 0.05 * m + 0.012;
  [0, 1].forEach((i) => {
    const s = i ? 1 : -1,
      sh = [s * 0.225, 1.06, 0],
      h = (o.hands && o.hands[i]) || [s * 0.33, 0.68, 0.1];
    const el = [(sh[0] + h[0]) / 2 + s * 0.1, (sh[1] + h[1]) / 2 - 0.05, (sh[2] + h[2]) / 2 - 0.05];
    setLimb(armU[i], sh, el);
    setLimb(armL[i], el, h);
    hands[i].position.set(...h);
    const f = (o.feet && o.feet[i]) || [s * 0.12, 0.06, 0.03];
    setLimb(legs[i], [s * 0.1, 0.6, 0], f);
    shoes[i].position.set(f[0], f[1], f[2] + 0.04);
  });
}

// ---------- robot
const rob = new THREE.Group();
scene.add(rob);
const orM = mat("#ff8a1f", { roughness: 0.28, clearcoat: 0.8 }),
  dkM = mat("#33384a", { metalness: 0.4, roughness: 0.4 });
const rBody = mesh(sph(0.36, 56, 40), orM, null, rob);
const vis = mesh(
  sph(0.3, 48, 32),
  mat("#151a2a", { roughness: 0.12, clearcoat: 1 }),
  [0, 0.03, 0.115],
  rob,
);
vis.scale.set(0.95, 0.72, 0.9);
const belt = mesh(new THREE.TorusGeometry(0.352, 0.022, 14, 60), dkM, [0, -0.09, 0], rob);
belt.rotation.x = Math.PI / 2;
const glow = new THREE.MeshBasicMaterial({ color: "#8dfbff", toneMapped: false });
const rEyes = [-1, 1].map((s) => {
  const e = mesh(sph(0.056), glow, [s * 0.115, 0.055, 0.352], rob);
  e.castShadow = false;
  return e;
});
const rMouth = mesh(
  new THREE.TorusGeometry(0.06, 0.015, 10, 26, Math.PI),
  glow,
  [0, -0.045, 0.37],
  rob,
);
rMouth.rotation.z = Math.PI;
rMouth.castShadow = false;
const bucket = new THREE.Group();
rob.add(bucket);
bucket.position.set(0.04, 0.36, 0);
mesh(
  cyl(0.16, 0.2, 0.2),
  mat("#c9ced9", { metalness: 0.7, roughness: 0.25 }),
  [0, 0.04, 0],
  bucket,
);
mesh(cyl(0.165, 0.165, 0.03), paintM, [0, 0.14, 0], bucket);
[0.3, 1.5, 2.4].forEach((a) => {
  const d = mesh(
    new THREE.CapsuleGeometry(0.022, 0.08, 6, 12),
    paintM,
    [Math.cos(a) * 0.168, 0.09, Math.sin(a) * 0.168],
    bucket,
  );
});
const jet = mesh(
  new THREE.ConeGeometry(0.075, 0.17, 24),
  new THREE.MeshBasicMaterial({ color: "#9fe8ff", transparent: true, opacity: 0.75 }),
  [0, -0.42, 0],
  rob,
);
jet.rotation.x = Math.PI;
jet.castShadow = false;
const rArm = [0, 1].map(() => limb(0.036, dkM, rob));
const roll = [0, 1].map(() => {
  const g = new THREE.Group();
  rob.add(g);
  const c = mesh(cyl(0.075, 0.075, 0.3), paintM, null, g);
  c.rotation.z = Math.PI / 2;
  mesh(cyl(0.02, 0.02, 0.36), dkM, null, g).rotation.z = Math.PI / 2;
  return g;
});
function poseRob(t, o) {
  rob.visible = o.on !== false;
  rob.position.set(o.p[0], o.p[1] + Math.sin(t * 5) * 0.03, o.p[2]);
  rob.rotation.set(o.rx || 0, o.ry || 0, (o.rz || 0) + Math.sin(t * 7) * 0.03);
  rob.scale.setScalar(o.s || 1);
  const sq = o.sq || 0;
  rBody.scale.set(1 + sq, 1 - sq, 1 + sq);
  const b = blink(t, 1.2);
  rEyes.forEach((e, i) => {
    e.scale.set(1 * (o.big || 1), Math.max(0.1, b * (o.big || 1)), 0.5);
    e.position.x = (i ? 1 : -1) * 0.115 + (o.lx || 0) * 0.04;
  });
  const m = o.mouth || 0;
  rMouth.scale.set(1.2, 0.5 + m * 1.6, 1);
  [0, 1].forEach((i) => {
    const s = i ? 1 : -1,
      h = (o.hands && o.hands[i]) || [s * 0.62, 0, 0.2];
    setLimb(rArm[i], [s * 0.33, -0.04, 0.02], h);
    roll[i].position.set(...h);
    roll[i].rotation.set(t * 12, 0, 0);
  });
  jet.scale.set(1, 0.8 + Math.sin(t * 40) * 0.2, 1);
}

// ---------- Kloster
const klo = new THREE.Group();
scene.add(klo);
const crM = mat("#ffd383", { roughness: 0.6 }),
  amM = mat("#d99a3d", { roughness: 0.6 }),
  dfM = mat("#2a1b12", { roughness: 0.25, clearcoat: 0.8 }),
  whM = new THREE.MeshBasicMaterial({ color: "#fff8e8" });
const kb = mesh(
  new THREE.LatheGeometry(
    [
      [0, 0],
      [0.15, 0],
      [0.19, 0.02],
      [0.215, 0.07],
      [0.225, 0.16],
      [0.22, 0.26],
      [0.195, 0.36],
      [0.15, 0.44],
      [0.09, 0.495],
      [0, 0.515],
    ].map((p) => new THREE.Vector2(...p)),
    56,
  ),
  crM,
  [0, 0.035, 0],
  klo,
);
kb.geometry.computeVertexNormals();
mesh(new THREE.TorusGeometry(0.216, 0.014, 12, 56), whM, [0, 0.12, 0], klo).rotation.x =
  Math.PI / 2;
const kf = mesh(sph(0.17, 48, 32), amM, [0, 0.315, 0.085], klo);
kf.scale.set(0.98, 0.78, 0.8);
const kd = mesh(sph(0.157, 48, 32), dfM, [0, 0.315, 0.102], klo);
kd.scale.set(0.98, 0.77, 0.8);
const kEyes = [-1, 1].map((s) => {
  const e = mesh(
    new THREE.CapsuleGeometry(0.018, 0.034, 8, 16),
    whM,
    [s * 0.056, 0.335, 0.218],
    klo,
  );
  e.castShadow = false;
  return e;
});
const kMouth = mesh(sph(0.032), whM, [0, 0.275, 0.224], klo);
kMouth.castShadow = false;
const tip = [];
for (let i = 0; i < 22; i++) tip.push(mesh(sph(1, 24, 18), crM, null, klo));
const lampK = new THREE.MeshStandardMaterial({
  color: "#ff4a26",
  emissive: "#ff2a08",
  emissiveIntensity: 0.3,
});
const kLamp = mesh(sph(0.045), lampK, null, klo);
const kFeet = [-1, 1].map((s) => mesh(sph(0.055), dfM, [s * 0.08, 0.03, 0.05], klo));
kFeet.forEach((f) => f.scale.set(1, 0.6, 1.3));
const kArm = [0, 1].map(() => limb(0.034, amM, klo)),
  kHand = [0, 1].map(() => mesh(sph(0.043), dfM, null, klo));
const card = new THREE.Group();
klo.add(card);
mesh(box(0.42, 0.3, 0.02, 0.01), mat("#ffffff"), null, card);
const cardF = mesh(
  new THREE.PlaneGeometry(0.39, 0.27),
  new THREE.MeshBasicMaterial({
    map: tex(780, 540, (c, w, h) => {
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#2b3140";
      c.font = "800 62px Inter";
      c.textAlign = "center";
      c.fillText("1 правка", w / 2, 110);
      c.fillStyle = "#b9b3a8";
      roundR(c, 50, 210, 260, 130, 40);
      c.fill();
      c.fillStyle = "#1467ff";
      roundR(c, 470, 210, 260, 130, 40);
      c.fill();
      c.fillStyle = "#fff";
      c.font = "800 48px Inter";
      c.fillText("Купить", 180, 292);
      c.fillText("Купить", 600, 292);
      c.fillStyle = "#2b3140";
      c.font = "900 80px Inter";
      c.fillText("→", 390, 300);
      c.fillStyle = "#4fae62";
      c.font = "800 44px Inter";
      c.fillText("больше ничего не тронуто", w / 2, 450);
    }),
    toneMapped: false,
  }),
  [0, 0, 0.0115],
  card,
);
cardF.castShadow = false;
function poseKlo(t, o) {
  klo.visible = o.on !== false;
  klo.position.set(...o.p);
  klo.position.y += o.y || 0;
  klo.rotation.set(0, o.ry || 0, o.rz || 0);
  const sq = o.sq || 0;
  klo.scale.set((1 + sq) * (o.s || 1), (1 - sq) * (o.s || 1), (1 + sq) * (o.s || 1));
  const b = blink(t, 0.9);
  kEyes.forEach((e, i) => {
    e.scale.y = Math.max(0.15, b);
    e.position.x = (i ? 1 : -1) * 0.056 + (o.lx || 0) * 0.02;
  });
  kMouth.scale.set(1, 0.35 + (o.mouth || 0) * 0.8, 0.35);
  const sway = Math.sin(t * 2.4) * 0.03;
  let P;
  tip.forEach((s, i) => {
    const k = i / 21;
    const x = Math.sin(k * 1.75) * 0.21 + sway * k,
      y = 0.46 + Math.sin(k * 2.15) * 0.17;
    s.position.set(x, y, 0);
    s.scale.setScalar(lerp(0.13, 0.028, Math.pow(k, 0.72)));
    P = [x, y];
  });
  kLamp.position.set(P[0] + 0.03, P[1] - 0.015, 0);
  lampK.emissiveIntensity = 0.25 + (o.lamp || 0) * 0.5;
  [0, 1].forEach((i) => {
    const s = i ? 1 : -1,
      h = (o.hands && o.hands[i]) || [s * 0.27, 0.13, 0.06];
    setLimb(kArm[i], [s * 0.19, 0.22, 0.03], h);
    kHand[i].position.set(...h);
  });
  card.visible = !!o.card;
  if (o.card) {
    card.position.set(...o.card);
    card.rotation.set(-0.06, 0, Math.sin(t * 3) * 0.02);
  }
}

// ---------- smoke, drops, stars
const smoke = [];
for (let i = 0; i < 34; i++) {
  const m = mesh(
    sph(0.1, 20, 16),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color("#4a4556").lerp(new THREE.Color("#a59fb0"), rnd(i + 3)),
      roughness: 1,
    }),
  );
  smoke.push(m);
}
function setSmoke(t, t0, p) {
  smoke.forEach((s, i) => {
    const a = t - t0 - i * 0.06;
    s.visible = a > 0 && t0 > 0;
    if (!s.visible) return;
    const l = (a % 2.04) / 2.04;
    s.position.set(
      p[0] + (rnd(i) - 0.5) * (0.35 + l * 0.35) + Math.sin(a * 2 + i) * 0.05,
      p[1] + l * 1.05,
      p[2] + (rnd(i + 30) - 0.5) * 0.2,
    );
    s.scale.setScalar(Math.sin(Math.min(1, l * 1.05) * Math.PI) * (0.9 + rnd(i + 8) * 0.7) + 0.02);
  });
}
const splat = [];
for (let i = 0; i < 40; i++) {
  splat.push(mesh(sph(0.03 + rnd(i) * 0.03, 14, 10), paintM));
}
function setSplat(t, t0, p, pow = 1) {
  splat.forEach((s, i) => {
    const a = t - t0;
    s.visible = a > 0 && a < 1.1;
    if (!s.visible) return;
    const an = rnd(i) * 6.28,
      v = (0.8 + rnd(i + 60) * 1.6) * pow;
    const y = p[1] + (1.5 + rnd(i + 20) * 2.1) * pow * a - 4.9 * a * a;
    s.position.set(
      p[0] + Math.cos(an) * v * a,
      Math.max(0.03, y),
      p[2] + Math.sin(an) * v * a * 0.6 + a * 0.5,
    );
    const st = clamp(1.4 - a);
    s.scale.set(st, st * 1.4, st);
  });
}
const flashL = new THREE.PointLight("#ff5a3c", 0, 5, 1.5);
flashL.position.set(0.1, 1.3, 0.8);
scene.add(flashL);

// ---------- speech
export const LINES = [
  { a: 2.9, b: 4.7, who: "t", text: "Я просил *ОДНУ* кнопку!" },
  { a: 5.1, b: 7.5, who: "r", text: "Готово! И стену, и лампу, и *кота!*" },
  { a: 8.5, b: 10.7, who: "r", text: "Ещё *холодильник* улучшил!" },
  { a: 14.0, b: 15.7, who: "t", text: "Что ты вообще *поменял?!*" },
  { a: 16.0, b: 17.4, who: "r", text: "*ВСЁ!*" },
  { a: 19.9, b: 22.2, who: "k", text: "Вот правка. *Оставить?*" },
  { a: 22.6, b: 23.7, who: "t", text: "*Оставляй!*" },
];
const talk = (t, who) => {
  const l = LINES.find((l) => l.who === who && t >= l.a && t <= l.b - 0.25);
  return l ? 0.35 + 0.65 * Math.abs(Math.sin((t - l.a) * 15) * Math.cos((t - l.a) * 6.3 + 1)) : 0;
};
const COLORS = { t: "#7dffb0", r: "#ffb04a", k: "#ffe394" };
function words(text, size, y, color, pop, max = 940) {
  ctx.save();
  ctx.scale(S, S);
  ctx.font = `900 ${size}px Inter`;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  let hot = false;
  const ws = text.split(" ").map((w) => {
    const st = w.startsWith("*");
    if (st) hot = true;
    const r = { w: w.replaceAll("*", ""), hot };
    if (w.endsWith("*") || /\*[!?.,]*$/.test(w)) hot = false;
    return r;
  });
  const rows = [[]];
  let len = 0;
  const sp = ctx.measureText(" ").width;
  ws.forEach((w) => {
    const l = ctx.measureText(w.w).width;
    if (len + l > max && rows.at(-1).length) {
      rows.push([]);
      len = 0;
    }
    rows.at(-1).push({ ...w, l });
    len += l + sp;
  });
  ctx.translate(W / 2, y);
  ctx.scale(pop, pop);
  rows.forEach((r, i) => {
    const tot = r.reduce((s, w) => s + w.l + sp, -sp);
    let x = -tot / 2;
    const yy = (i - (rows.length - 1) / 2) * size * 1.16;
    r.forEach((w) => {
      ctx.strokeStyle = "#1b1220";
      ctx.lineWidth = size * 0.24;
      ctx.strokeText(w.w, x, yy);
      ctx.fillStyle = w.hot ? color : "#fff";
      ctx.fillText(w.w, x, yy);
      x += w.l + sp;
    });
  });
  ctx.restore();
}

// ---------- the film
const cam = (p, l, fov = 38) => {
  camera.position.set(...p);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...l);
};
const mix = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));
const shakeCam = (t, a) => {
  camera.position.x += Math.sin(t * 71) * a;
  camera.position.y += Math.sin(t * 93 + 2) * a;
};
export const DUR = 29;
const CATP = [0.86, DY, 0.12];
window.seek = (t) => {
  // paint state
  const messy = t < 18.1 || (t >= 24.0 && t < 25.7 && false),
    clean = t >= 18.1;
  const P = messy ? 1 : 0;
  const st = [
    [1.4, 4.4],
    [3.6, 5.2],
    [5.0, 6.1],
    [6.0, 7.0],
    [6.8, 7.8],
    [7.6, 8.4],
    [8.2, 9.0],
  ];
  const sk = (i) =>
    i > 6 ? 0 : P * (i === 0 ? lerp(0.35, 1, smooth(seg(t, 1.0, 4.2))) : smooth(seg(t, ...st[i])));
  strokes.forEach((s, i) => setStroke(i, sk(i), st[i][0], t, sk(i + 1)));
  const lateBlue = P * smooth(seg(t, 6.2, 7.2));
  for (const m of [lampM, mugM]) setBlue(m, P);
  for (const m of [...bookMs, shelfM, potM, leafM, winM]) setBlue(m, lateBlue);
  setBlue(deskM, P * smooth(seg(t, 10.5, 11.5)) * 0.0);
  setBlue(lapM, 0);
  const fr = P * smooth(seg(t, 8.5, 10.6));
  setBlue(frM, fr);
  setBlue(frH, fr);
  pud.visible = !!P && t > 10;
  drop.visible = false;
  setSplat(t, -9, [0, 0, 0]);
  setSmoke(t, -1, [0, 0, 0]);
  flashL.intensity = 0;
  lampL.intensity = P ? 0.5 : 1.3;
  scrM.map = messy ? (t > 12.9 ? tErr : tGrey) : t > 23.6 ? tBlue : tGrey;
  let T = { p: [-0.78, 0, 0.1], ry: 0.35 },
    R = { p: [1.1, 2.3, -0.9], ry: -0.2 },
    C = { p: CATP, ry: -0.1, blue: 1, pup: 0.45 },
    K = { on: false, p: [0, 0, 0] };
  const mt = talk(t, "t"),
    mr = talk(t, "r"),
    mk = talk(t, "k");

  if (t < 5.0) {
    const y = strokes[0].y;
    const k = smooth(seg(t, 1.0, 4.2));
    const x = lerp(strokes[0].a, strokes[0].b, lerp(0.35, 1, k));
    R = {
      p: [clamp(x - 0.5, -0.9, 1.25), 2.72 + Math.sin(t * 9) * 0.05, -1.05],
      ry: 0.5 + Math.sin(t * 5) * 0.2,
      hands: [
        [-0.6, 0.35 + Math.sin(t * 16) * 0.2, 0.1],
        [0.55, 0.45 + Math.cos(t * 16) * 0.2, -0.15],
      ],
      big: 1.15,
      mouth: 0.6,
    };
    const yell = smooth(seg(t, 2.8, 3.05));
    const sh = Math.sin(t * 24) * 0.03 * yell;
    T = {
      ...T,
      ry: 0.45,
      hy: lerp(0.25, -0.05, yell) + sh,
      hx: -0.06 * yell,
      mouth: mt * 1.1 || 0.35,
      wide: 0.4,
      pup: 0.6,
      brow: 1.3,
      angry: yell * 0.9,
      lx: 0.2,
      bx: -0.05 * yell,
      hands: [
        mix([-0.33, 0.7, 0.15], [-0.42, 1.5 + sh * 2, 0.22], yell),
        mix([0.33, 0.7, 0.15], [0.44, 1.42 - sh * 2, 0.24], yell),
      ],
    };
    C = {
      ...C,
      ry: -0.12,
      hz: Math.sin(t * 1.3) * 0.05,
      pup: 0.4,
      open: 1.08,
      ears: 0.05,
      mouth: t > 0.55 && t < 1.05 ? 1 : 0.05,
      lx: t > 1.6 ? -0.5 : 0,
      ly: t > 1.6 ? 0.2 : 0,
    };
    if (t < 1.35) {
      const z = smooth(seg(t, 0, 1.35));
      cam([0.84, DY + 0.56, lerp(1.95, 1.8, z)], [0.86, DY + 0.47, 0.1], 34);
    } else {
      const k2 = outCubic(seg(t, 1.35, 2.2));
      cam(
        mix([0.84, DY + 0.56, 1.8], [0.05, 1.85, 6.5], k2),
        mix([0.86, DY + 0.47, 0.1], [0.02, 1.72, -0.2], k2),
        lerp(34, 38, k2),
      );
      if (yell) {
        const z = smooth(seg(t, 2.85, 3.3));
        camera.position.lerp(new THREE.Vector3(-0.55, 1.6, 4.0), z * 0.85);
        camera.lookAt(lerp(0.02, -0.55, z), lerp(1.72, 1.5, z), -0.1);
        shakeCam(t, 0.008);
      }
    }
    const dl = (t * 1.25) % 1;
    drop.visible = t < 1.35;
    drop.position.set(0.86 - 0.1, DY + 0.36 - dl * dl * 0.34, 0.33);
  } else if (t < 8.4) {
    const i = t < 6.05 ? 2 : t < 7 ? 3 : 4,
      s = strokes[i],
      k = smooth(seg(t, ...st[i]));
    const x = clamp(s.dir > 0 ? lerp(s.a, s.b, k) : lerp(s.b, s.a, k), -0.75, 0.8);
    const face = t > 5.0 && mr > 0;
    R = {
      p: [x, s.y + 0.15, -0.9],
      ry: face ? 0.05 : s.dir * 0.4,
      rz: -s.dir * 0.22,
      hands: [
        [-0.62, 0.35 + Math.sin(t * 20) * 0.25, -0.1],
        [0.62, 0.35 - Math.sin(t * 20) * 0.25, -0.1],
      ],
      mouth: mr,
      big: 1.2,
    };
    T = {
      ...T,
      p: [-0.72, 0, 0.35],
      ry: 0.45,
      hy: clamp(x * 0.35, -0.5, 0.5),
      hx: -0.12,
      mouth: 0.5,
      pup: 0.6,
      brow: 1.4,
      sad: 0.8,
      hands: [
        [-0.2, 1.42, 0.27],
        [0.26, 1.42, 0.27],
      ],
      lx: x * 0.4,
      ly: 0.2,
    };
    C = { ...C, hy: clamp(x * 0.5, -0.6, 0.4), hx: -0.2, lx: x * 0.4, ly: 0.4, pup: 0.55 };
    const z = seg(t, 5, 8.4);
    cam([-0.05, 1.85, 6.3 - z * 0.3], [-0.05, 1.75, -0.5]);
  } else if (t < 10.9) {
    const k = seg(t, 8.4, 9.0),
      w = Math.sin(t * 13);
    R = {
      p: [lerp(1.0, 1.72, outBack(k)), 1.95 + Math.sin(t * 6.5) * 0.35, -0.15],
      ry: mr > 0 ? -0.15 : 0.7,
      rz: 0.12,
      hands: [
        [-0.6, 0.2 - w * 0.12, 0.15],
        [0.6, 0.15 + w * 0.32, -0.25],
      ],
      mouth: mr,
      big: 1.25,
    };
    T = {
      ...T,
      p: [0.75, 0, 0.75],
      ry: 0.75,
      mouth: 0.8,
      brow: 1.5,
      pup: 0.5,
      sad: 1,
      hands: [
        [-0.5, 1.5 + w * 0.08, 0.2],
        [0.5, 1.5 - w * 0.08, 0.2],
      ],
      hy: 0.15,
    };
    const z = seg(t, 8.4, 10.9);
    cam([1.25, 1.8, 5.7 - z * 0.4], [1.4, 1.62, -0.6]);
    setSplat(t, 9.0, [2.0, 1.7, -0.5], 0.8);
  } else if (t < 12.7) {
    const u = t - 10.9,
      sl = 0.85;
    const x = lerp(1.1, -0.5, seg(u, 0, sl));
    const f = seg(u, sl, sl + 0.55),
      run = Math.sin(u * 26);
    if (u < sl)
      T = {
        p: [x, Math.abs(run) * 0.06, 0.85],
        ry: -0.75,
        bx: 0.25,
        mouth: 0.9,
        angry: 1,
        pup: 0.7,
        hands: [
          [-0.35, 1.2, 0.35 * run],
          [0.35, 1.2, -0.35 * run],
        ],
        feet: [
          [-0.12, 0.08 + Math.max(0, run) * 0.25, run * 0.35],
          [0.12, 0.08 + Math.max(0, -run) * 0.25, -run * 0.35],
        ],
      };
    else {
      const up = Math.sin(f * Math.PI) * 0.55,
        ld = u > sl + 0.55;
      T = {
        p: [lerp(-0.5, -0.82, f), 0, 0.85],
        y: up + f * 0.27,
        rz: -f * 1.42,
        ry: 0,
        mouth: ld ? 0.25 : 1,
        pup: ld ? 0.35 : 0.4,
        brow: 1.5,
        sad: 1,
        hands: [
          [-0.5, 1.35, 0.25],
          [0.55, 1.35, 0.25],
        ],
        feet: [
          [-0.25, 0.12, 0.2],
          [0.22, 0.02, 0.25],
        ],
      };
      setSplat(t, 10.9 + sl + 0.5, [0.1, 0.05, 0.6], 1.0);
    }
    R = { p: [0.95, 2.2, -0.7], ry: -0.3, big: 1.1, mouth: 0.4 };
    C = { ...C, hy: -0.4, lx: -0.5, ly: -0.3 };
    cam([0.12, 1.5, 5.6], [0.1, 1.15, 0]);
    if (u > sl + 0.5 && u < sl + 0.8) shakeCam(t, 0.03);
  } else if (t < 13.9) {
    const z = outCubic(seg(t, 12.7, 13.1));
    R = { on: false, p: [0, 0, 0] };
    T = { ...T, p: [-3, 0, 0] };
    C = { ...C, hy: -0.7, lx: -0.6, pup: 0.4 };
    cam(mix([0.2, 1.5, 2.8], [0.16, 1.34, 1.85], z), [0.13, 1.2, 0], 36);
    setSmoke(t, 12.9, [0.12, 1.22, -0.18]);
    flashL.intensity = 4 * (0.5 + 0.5 * Math.sin(t * 22));
    shakeCam(t, 0.006 + 0.03 * clamp(1 - Math.abs(t - 12.95) * 5));
  } else if (t < 18.1) {
    setSmoke(t, 12.5, [0.12, 1.22, -0.18]);
    flashL.intensity = 1.6 * (0.5 + 0.5 * Math.sin(t * 14));
    const al = t > 15.85;
    const pr = al ? outBack(seg(t, 15.85, 16.2)) : 0;
    const sh = mt ? Math.sin(t * 26) * 0.03 : 0;
    T = {
      ...T,
      p: [-0.68, 0, 0.35],
      ry: 0.65,
      mouth: al ? 0.45 : mt,
      wide: 0.5,
      angry: al ? 0 : 1,
      sad: al ? 1 : 0,
      brow: al ? 1.6 : 0.2,
      pup: al ? 0.35 : 0.7,
      hy: 0.1 + sh,
      hx: -0.12,
      ly: 0.12,
      lx: 0.2,
      bx: al ? -0.05 : 0.08,
      hands: al
        ? [
            [-0.16, 1.62, 0.26],
            [0.2, 1.62, 0.26],
          ]
        : [
            [-0.4, 0.75, 0.1],
            [0.5, 1.38 + sh, 0.4],
          ],
    };
    R = {
      p: [lerp(0.62, 0.5, pr), lerp(2.12, 2.18, pr), lerp(-0.35, 0.35, pr)],
      ry: al ? -0.05 : -0.55,
      s: 1 + pr * 0.12,
      sq: al ? 0.06 * Math.sin(seg(t, 15.85, 16.6) * 12) * (1 - seg(t, 15.85, 16.6)) : 0,
      big: al ? 1.35 : 1,
      mouth: al ? 0.5 + mr : 0.2,
      hands: al
        ? [
            [-0.68, 0.5, 0.15],
            [0.68, 0.5, 0.15],
          ]
        : [
            [-0.5, -0.3, 0.2],
            [0.5, -0.3, 0.2],
          ],
    };
    C = { ...C, hx: -0.15, lx: al ? -0.2 : 0, ly: 0.35 };
    const z = seg(t, 13.9, 18.1);
    cam([-0.05, 1.75, 5.7 - z * 0.4], [-0.05, 1.66, 0]);
    if (al && t < 16.3) shakeCam(t, 0.018);
  } else if (t < 25.7) {
    C = { ...C, blue: 1, pup: 0.75 };
    R = { on: false, p: [0, 0, 0] };
    const pop = seg(t, 19.0, 19.45),
      up = outBack(pop);
    const say = t > 19.75,
      dn = seg(t, 23.5, 23.9);
    K = {
      on: t > 19.0,
      p: [0.52, DY, 0.24],
      ry: -0.12,
      s: 1.18 * clamp(up, 0, 1.2),
      y: Math.sin(pop * Math.PI) * 0.35,
      sq: Math.sin(seg(t, 19.4, 20) * 12) * 0.08 * (1 - seg(t, 19.4, 20)),
      mouth: mk || (t > 22.5 ? 1 : 0.2),
      lamp: mk + (t > 23.5 ? 1 : 0),
      hands: say
        ? [
            [-0.2, 0.17, 0.27],
            [0.2, 0.17, 0.27],
          ]
        : null,
      card: say && dn < 1 ? [0, lerp(0.12, 0.05, dn), 0.32] : null,
      lx: t > 22.4 ? -0.6 : 0,
    };
    if (t > 23.9)
      K.hands = [
        [-0.3, 0.4 + Math.sin(t * 14) * 0.04, 0.05],
        [0.3, 0.4 - Math.sin(t * 14) * 0.04, 0.05],
      ];
    const nod = t > 22.4 && t < 23.7 ? Math.sin((t - 22.4) * 11) * 0.13 : 0,
      hp = t > 21.6;
    T = {
      ...T,
      p: [-0.62, 0, 0.12],
      ry: 0.45,
      happy: hp || t < 19,
      hx: 0.08 + nod,
      hy: t > 19 ? 0.3 : 0.1,
      lx: 0.35,
      ly: -0.25,
      brow: t > 19 && !hp ? 1 : 0.3,
      mouth: mt,
      hands:
        t > 22.5 && t < 24.4
          ? [
              [-0.32, 0.72, 0.15],
              [0.4, 1.25, 0.3],
            ]
          : null,
    };
    if (t < 19.75) {
      const z = seg(t, 18.1, 19.75);
      cam([0.05, 1.75, 5.9 - z * 0.3], [0.05, 1.6, 0]);
    } else if (t < 22.4) {
      const z = outCubic(seg(t, 19.75, 20.3));
      cam(
        mix([0.05, 1.75, 5.6], [0.47, 1.3, 2.95], z),
        mix([0.05, 1.6, 0], [0.5, 1.03, 0.2], z),
        37,
      );
    } else if (t < 24.1) cam([-0.08, 1.65, 5.2 - seg(t, 22.4, 24.1) * 0.3], [-0.05, 1.5, 0.05]);
    else {
      const z = smooth(seg(t, 24.1, 25.7));
      C = {
        ...C,
        open: t > 24.9 ? 0.55 : 1,
        pup: 0.85,
        mouth: t > 24.95 && t < 25.35 ? 0.9 : 0,
        hx: 0.05,
      };
      K.on = false;
      cam([0.84, DY + 0.56, lerp(1.95, 1.65, z)], [0.86, DY + 0.46, 0.1], 34);
    }
  } else {
    R = { on: false, p: [0, 0, 0] };
    T = { ...T, p: [-6, 0, 0] };
    const pop = outBack(seg(t, 25.75, 26.2));
    C = { ...C, p: [0.98, DY, 0.05], ry: -0.35, pup: 0.8, open: 0.75, lx: -0.4 };
    K = {
      on: true,
      p: [0.42, DY, 0.2],
      s: 1.15 * clamp(pop, 0, 1.2),
      ry: 0,
      mouth: 1,
      lamp: 0.6 + Math.sin(t * 5) * 0.4,
      hands: [
        [-0.3, 0.16, 0.08],
        [0.34, 0.47 + Math.sin(t * 11) * 0.05, 0.08],
      ],
      y: Math.abs(Math.sin(clamp(t - 26.2, 0, 0.8) * 7.85)) * 0.08,
    };
    cam([0.46, 1.5, 2.75 - seg(t, 25.7, 29) * 0.12], [0.5, 1.26, 0.1], 38);
    lap.visible = false;
  }
  if (t < 25.7) lap.visible = true;
  poseTim(t, T);
  poseRob(t, R);
  poseCat(t, C);
  poseKlo(t, K);
  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 0);

  // ---------- text
  if (t < 2.75)
    words(
      "Попросил ИИ *добавить кнопку*",
      92,
      330,
      "#ffd84a",
      t < 0.05 ? 1 : 1 + 0.03 * Math.sin(Math.min(t * 9, 3.14)),
    );
  if (t >= 18.1) {
    const f = 1 - seg(t, 18.1, 18.35);
    if (f > 0) {
      ctx.fillStyle = `rgba(255,250,235,${f})`;
      ctx.fillRect(0, 0, out.width, out.height);
    }
  }
  if (t > 18.2 && t < 19.8)
    words(
      "А если бы он *сначала спросил?*",
      92,
      330,
      "#ffd84a",
      clamp(outBack(seg(t, 18.2, 18.45)), 0.01, 1.2),
    );
  if (t > 24.3 && t < 25.7)
    words("Кота *не отмыли*", 92, 330, "#7db4ff", clamp(outBack(seg(t, 24.3, 24.55)), 0.01, 1.2));
  for (const l of LINES)
    if (t >= l.a && t < l.b)
      words(
        l.text,
        l.text.length < 10 ? 170 : 88,
        1420,
        COLORS[l.who],
        clamp(outBack(seg(t, l.a, l.a + 0.18)), 0.01, 1.2),
      );
  if (t > 26.0) {
    words("ИИ предлагает.", 100, 235, "#ffd84a", clamp(outBack(seg(t, 26.0, 26.25)), 0.01, 1.2));
    if (t > 26.6)
      words("*Решаешь ты.*", 124, 372, "#ffd84a", clamp(outBack(seg(t, 26.6, 26.85)), 0.01, 1.2));
    if (t > 27.2) {
      const p = clamp(outBack(seg(t, 27.2, 27.45)), 0.01, 1.2);
      words("Kloster AI Studio", 92, 1480, "#fff", p);
      words("*kloster-ai.com*", 62, 1585, "#ffe394", p);
    }
  }
};
window.frame = (t) => {
  window.seek(t);
  return out.toDataURL("image/jpeg", 0.94);
};
window.ready = document.fonts.load("900 80px Inter", "Яw").then(() => true);
