import { execFile } from "node:child_process";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface GenerateOgImageOptions {
  iconPath?: string;
  outputPath?: string;
  width?: number;
  height?: number;
}

const DEFAULT_ICON_PATH = resolve(import.meta.dirname, "../public/icon.svg");
const GUILLOCHE_PATH = resolve(import.meta.dirname, "../public/guilloche.svg");
const DEFAULT_OUTPUT_PATH = resolve(import.meta.dirname, "../public/og-image.png");
const DEFAULT_WIDTH = 1200;
const DEFAULT_HEIGHT = 630;

export async function buildOgSvg(iconPath: string = DEFAULT_ICON_PATH): Promise<string> {
  let innerIconElements: string;
  try {
    const iconSvgContent = await readFile(iconPath, "utf8");
    const match = iconSvgContent.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
    innerIconElements = match ? match[1].trim() : "";
  } catch {
    // Fallback to default Lucide IdCard icon paths
    innerIconElements = `
      <path d="M16 10h2"/>
      <path d="M16 14h2"/>
      <path d="M6.17 15a3 3 0 0 1 5.66 0"/>
      <circle cx="9" cy="11" r="2"/>
      <rect x="2" y="5" width="20" height="14" rx="2"/>
    `.trim();
  }

  const guilloche = await readFile(GUILLOCHE_PATH, "utf8");
  const guillocheLines = guilloche.match(/<path[^>]*\/>/)?.[0] ?? "";

  // The tile is 288×96; drawn at 3.125× it fills a band 300 high and repeats every 900.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${DEFAULT_WIDTH}" height="${DEFAULT_HEIGHT}" viewBox="0 0 ${DEFAULT_WIDTH} ${DEFAULT_HEIGHT}">
  <rect width="${DEFAULT_WIDTH}" height="${DEFAULT_HEIGHT}" fill="#ffffff"/>
  <rect width="${DEFAULT_WIDTH}" height="300" fill="#f5f5f5"/>
  <g id="guilloche" fill="none" stroke="#8a8a8a" stroke-width="0.4">
    <g transform="scale(3.125)">${guillocheLines}</g>
    <g transform="translate(900 0) scale(3.125)">${guillocheLines}</g>
  </g>
  <rect y="299" width="${DEFAULT_WIDTH}" height="2" fill="#e5e5e5"/>

  <circle cx="176" cy="300" r="86" fill="#ffffff"/>
  <circle cx="176" cy="300" r="72" fill="#ffffff" stroke="#e5e5e5" stroke-width="2"/>
  <g transform="translate(140 264) scale(3)" fill="none" stroke="#171717" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    ${innerIconElements}
  </g>

  <text x="100" y="510" fill="#171717" stroke="#171717" stroke-width="3" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="104" font-weight="700" letter-spacing="-0.035em">Easy Auth</text>
</svg>`;
}

export async function generateOgImage(options: GenerateOgImageOptions = {}): Promise<string> {
  const iconPath = options.iconPath ?? DEFAULT_ICON_PATH;
  const outputPath = options.outputPath ?? DEFAULT_OUTPUT_PATH;

  const svgContent = await buildOgSvg(iconPath);
  const tempSvgPath = join(
    tmpdir(),
    `easy-auth-og-${Date.now()}-${Math.random().toString(36).slice(2)}.svg`,
  );

  try {
    await writeFile(tempSvgPath, svgContent, "utf8");
    await execFileAsync("sips", ["-s", "format", "png", tempSvgPath, "--out", outputPath]);
    return outputPath;
  } finally {
    await unlink(tempSvgPath).catch(() => {});
  }
}

if (import.meta.main) {
  generateOgImage()
    .then((out) => {
      console.log(`Successfully generated Open Graph image at: ${out}`);
    })
    .catch((err) => {
      console.error("Failed to generate Open Graph image:", err);
      process.exit(1);
    });
}
