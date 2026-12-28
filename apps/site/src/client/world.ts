import { isStill } from "./motion";
import fragment from "./world.frag.glsl?raw";

const VERTEX = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0, 1);
}`;
const TRAIL = 14;
const FRAME = 30;

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram();

  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);

    if (!shader) {
      return null;
    }

    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }

  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/**
 * The landscape behind the start page. It is drawn with one pixel for each cell and enlarged by CSS, so
 * it stays light on weak computers. The time of day follows the reader through the sections marked with
 * `data-day`. Without WebGL 2, the page keeps its grid. Returns a function that sets the time of day
 * until the reader scrolls on.
 */
export function setUpWorld(world: HTMLElement): ((day: number) => void) | null {
  const canvas = world.querySelector("canvas");
  const gl = canvas?.getContext("webgl2", { antialias: false, alpha: false });
  const program = gl ? createProgram(gl) : null;

  if (!canvas || !gl || !program) {
    return null;
  }

  gl.useProgram(program);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const places = {
    size: uniform("size"),
    time: uniform("time"),
    day: uniform("day"),
    cover: uniform("cover"),
    pointer: uniform("pointer"),
    trail: uniform("trail"),
  };
  const stops = [...document.querySelectorAll<HTMLElement>("[data-day]")];
  const hero = document.querySelectorAll<HTMLElement>("[data-above-sky]");
  const trail = new Float32Array(TRAIL * 3);
  let width = 0;
  let cell = 1;
  let base = 0.5;
  let forced: { day: number; from: number } | null = null;
  let pointerGoal = 0;
  let pointer = 0;
  let day = 0;
  let cover = 0;
  let time = 20;
  let last = 0;
  let next = 0;
  let drawn = "";

  const measure = () => {
    width = document.documentElement.clientWidth;
    cell = width < 760 ? 4 : Math.max(5, Math.round(innerHeight / 165));
    canvas.width = Math.ceil(width / cell);
    canvas.height = Math.ceil(innerHeight / cell);
    canvas.style.width = `${canvas.width * cell}px`;
    canvas.style.height = `${canvas.height * cell}px`;
    gl.viewport(0, 0, canvas.width, canvas.height);

    // The sky ends below the first text, so that the text always stands on black.
    const low = Math.max(...[...hero].map((part) => part.getBoundingClientRect().bottom + scrollY));
    base = Math.min(0.6, Math.max(0, (width < 760 ? 0.93 : 0.85) - low / innerHeight));
    drawn = "";
  };

  const dayHere = () => {
    const marks = stops.map((stop, index) => ({
      at: index === 0 ? 0 : stop.getBoundingClientRect().top + scrollY - innerHeight * 0.4,
      day: Number(stop.dataset.day),
    }));
    const after = marks.findIndex(({ at }) => at > scrollY);

    if (after < 1) {
      return after === 0 ? marks[0].day : (marks.at(-1)?.day ?? 0);
    }

    const [a, b] = [marks[after - 1], marks[after]];
    return a.day + ((b.day - a.day) * (scrollY - a.at)) / (b.at - a.at);
  };

  const draw = (now: number) => {
    requestAnimationFrame(draw);

    if (now - last < FRAME || !visible.size) {
      return;
    }

    const step = Math.min(0.1, (now - last) / 1000);
    const dayGoal = forced?.day ?? dayHere();
    const coverGoal = base + Math.min(1, scrollY / (innerHeight * 0.8)) * 0.95;
    last = now;

    if (isStill()) {
      const state = `${dayGoal} ${coverGoal}`;

      if (state === drawn) {
        return;
      }

      drawn = state;
      day = dayGoal;
      cover = coverGoal;
      trail.fill(0);
    } else {
      const ease = 1 - Math.exp(-step * 3.5);
      drawn = "";
      time += step;
      day += (dayGoal - day) * ease;
      cover += (coverGoal - cover) * ease;
      pointer += (pointerGoal - pointer) * ease;

      for (let index = 2; index < trail.length; index += 3) {
        trail[index] = Math.max(0, trail[index] - step * 0.9);
      }
    }

    gl.uniform2f(places.size, canvas.width, canvas.height);
    gl.uniform1f(places.time, time);
    gl.uniform1f(places.day, day);
    gl.uniform1f(places.cover, cover);
    gl.uniform1f(places.pointer, pointer);
    gl.uniform3fv(places.trail, trail);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // Behind the black sections, nobody sees the world, so it is not drawn there.
  const visible = new Set<Element>();
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        visible.add(target);
      } else {
        visible.delete(target);
      }
    }
  });
  document.querySelectorAll("[data-sky]").forEach((part) => observer.observe(part));

  addEventListener("resize", measure);
  addEventListener(
    "scroll",
    () => {
      if (forced && Math.abs(scrollY - forced.from) > innerHeight * 0.6) {
        forced = null;
      }
    },
    { passive: true },
  );
  addEventListener("pointermove", ({ pointerType, clientX, clientY }) => {
    if (pointerType !== "mouse" || isStill()) {
      return;
    }

    const x = clientX / cell;
    const y = canvas.height - clientY / cell;
    const newest = ((next + TRAIL - 1) % TRAIL) * 3;
    pointerGoal = (clientX / width) * 2 - 1;

    if (Math.hypot(trail[newest] - x, trail[newest + 1] - y) > 5) {
      trail.set([x, y, 1], next * 3);
      next = (next + 1) % TRAIL;
    }
  });
  canvas.addEventListener("webglcontextlost", () => world.removeAttribute("data-ready"));

  measure();
  cover = base;
  day = dayHere();
  // The text grows when its font arrives and when the button for the visitor's system appears.
  const text = new ResizeObserver(measure);
  hero.forEach((part) => text.observe(part));
  world.setAttribute("data-ready", "");
  requestAnimationFrame(draw);

  return (value) => {
    forced = { day: value, from: scrollY };
  };
}
