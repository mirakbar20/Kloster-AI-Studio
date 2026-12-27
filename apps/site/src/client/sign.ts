import { isStill } from "./motion";

const CELLS = 46;
const SIZE = 920;
const CHARACTERS = " .:-=+*%#@";

interface Cell {
  column: number;
  row: number;
  light: number;
  color: string;
}

function read(picture: HTMLImageElement): Cell[] {
  const small = document.createElement("canvas");
  small.width = small.height = CELLS;
  const context = small.getContext("2d", { willReadFrequently: true });

  if (!context) {
    return [];
  }

  context.drawImage(picture, 0, 0, CELLS, CELLS);
  const { data } = context.getImageData(0, 0, CELLS, CELLS);
  const cells: Cell[] = [];

  for (let index = 0; index < CELLS * CELLS; index += 1) {
    const [red, green, blue, alpha] = data.subarray(index * 4, index * 4 + 4);
    const light = (red * 0.3 + green * 0.59 + blue * 0.11) / 255;

    if (alpha >= 90 && light >= 0.2) {
      const color =
        red > 240 && green < 130
          ? "#ff7c47"
          : light > 0.93
            ? "#f1f1ec"
            : light > 0.75
              ? "#b2ff7d"
              : "#6fb74c";
      cells.push({ column: index % CELLS, row: Math.floor(index / CELLS), light, color });
    }
  }

  return cells;
}

/** Types the sign of Kloster in characters. The picture stays where this does not work. */
export async function setUpSign(picture: HTMLImageElement): Promise<void> {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const source = new Image();
  source.src = picture.src;
  await Promise.all([source.decode(), document.fonts.load('700 20px "JetBrains Mono Variable"')]);
  const cells = read(source);

  if (!context || cells.length === 0) {
    return;
  }

  const step = SIZE / CELLS;
  canvas.width = canvas.height = SIZE;
  canvas.className = picture.className;
  canvas.setAttribute("aria-hidden", "true");

  const draw = (time: number) => {
    context.clearRect(0, 0, SIZE, SIZE);
    context.font = `700 ${step * 1.12}px "JetBrains Mono Variable", monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";

    for (const { column, row, light, color } of cells) {
      const wave = Math.sin(column * 0.35 + row * 0.22 - time * 1.6) * 0.18;
      const level = Math.max(1, Math.min(9, Math.round((light + wave) * 8)));
      context.fillStyle = color;
      context.fillText(CHARACTERS[level], (column + 0.5) * step, (row + 0.5) * step);
    }
  };

  draw(0);
  picture.replaceWith(canvas);

  let timer: ReturnType<typeof setInterval> | undefined;
  new IntersectionObserver(([{ isIntersecting }]) => {
    clearInterval(timer);

    if (isIntersecting) {
      timer = setInterval(() => {
        if (!isStill()) {
          draw(performance.now() / 1000);
        }
      }, 90);
    }
  }).observe(canvas);
}
