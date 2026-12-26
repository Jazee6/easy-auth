import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";

/** Draws the seamless guilloche tile that src/styles.css uses as a mask. */
const OUTPUT_PATH = resolve(import.meta.dirname, "../public/guilloche.svg");
const WIDTH = 288;
const HEIGHT = 96;
const STEPS = 72;
const LINES = 15;

function drawLine(y: (angle: number) => number): string {
  const points: string[] = [];
  for (let step = 0; step <= STEPS; step += 1) {
    const x = (WIDTH * step) / STEPS;
    points.push(`${+x.toFixed(1)} ${+y((2 * Math.PI * step) / STEPS).toFixed(1)}`);
  }
  return `M${points.join("L")}`;
}

const paths: string[] = [];
for (let index = 0; index < LINES; index += 1) {
  const shift = (index / (LINES - 1)) * Math.PI;
  // Two braids with opposite envelopes; their crossings form the rosettes.
  paths.push(
    drawLine((a) => HEIGHT / 2 + 40 * Math.sin(a + shift) * (0.62 + 0.38 * Math.cos(2 * a))),
    drawLine((a) => HEIGHT / 2 + 40 * Math.sin(2 * a - shift) * (0.62 - 0.38 * Math.cos(2 * a))),
  );
}

await writeFile(
  OUTPUT_PATH,
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" fill="none" stroke="#000" stroke-width=".55"><path d="${paths.join("")}"/></svg>`,
);
