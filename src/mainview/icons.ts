import { ChevronDown, ChevronRight, File } from "lucide";
import type { IconNode } from "lucide";

export function iconSvg(node: IconNode, size = 14): string {
	const children = node
		.map(([tag, attrs]) => {
			const a = Object.entries(attrs)
				.map(([k, v]) => `${k}="${v}"`)
				.join(" ");
			return `<${tag} ${a}/>`;
		})
		.join("");
	return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${children}</svg>`;
}

export const CHEVRON_DOWN = iconSvg(ChevronDown);
export const CHEVRON_RIGHT = iconSvg(ChevronRight);
export const FILE_ICON = iconSvg(File);
