/**
 * Generates source.png from a Lucide icon SVG.
 * Run: bun run icon.iconset/generate-source.ts
 * Requires: @resvg/resvg-js (installed as dev dependency)
 */
import { PenLine } from "lucide";
import { Resvg } from "@resvg/resvg-js";

const SIZE = 1024;
const PADDING = 200; // padding around the icon
const BG_COLOR = "#2d2d2d";
const ICON_COLOR = "#ffffff";
const CORNER_RADIUS = 180;

// Build SVG paths from Lucide icon data
const iconPaths = PenLine.map(
	([tag, attrs]: [string, Record<string, string>]) => {
		const attrStr = Object.entries(attrs)
			.map(([k, v]) => `${k}="${v}"`)
			.join(" ");
		return `<${tag} ${attrStr}/>`;
	},
).join("\n    ");

// Lucide icons are 24x24 viewBox. Scale to fit within padding.
const iconSize = SIZE - PADDING * 2;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <rect width="${SIZE}" height="${SIZE}" rx="${CORNER_RADIUS}" ry="${CORNER_RADIUS}" fill="${BG_COLOR}"/>
  <g transform="translate(${PADDING}, ${PADDING}) scale(${iconSize / 24})"
     fill="none" stroke="${ICON_COLOR}" stroke-width="${1.5}" stroke-linecap="round" stroke-linejoin="round">
    ${iconPaths}
  </g>
</svg>`;

// Render to PNG
const resvg = new Resvg(svg);
const pngData = resvg.render();
const pngBuffer = pngData.asPng();

const outPath = new URL("source.png", import.meta.url).pathname;
await Bun.write(outPath, pngBuffer);
console.log(`Written ${outPath} (${pngBuffer.length} bytes)`);
