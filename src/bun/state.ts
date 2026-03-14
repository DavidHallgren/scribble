import { Utils } from "electrobun/bun";
import { join } from "path";
import { readFileSync, mkdirSync } from "fs";
import type { ColorMode } from "../shared/types";

export const DEFAULT_FONT_SIZE = 0.9;
export const DEFAULT_SIDEBAR_WIDTH = 260;
export const DEFAULT_ACCENT_COLOR = "#007aff";
export const DEFAULT_COLOR_MODE: ColorMode = "system";

export type AppState = {
	lastFolder?: string;
	fontSize?: number;
	sidebarWidth?: number;
	accentColor?: string;
	colorMode?: ColorMode;
	windowFrame?: { x: number; y: number; width: number; height: number };
};

const stateDir = Utils.paths.userData;
const statePath = join(stateDir, "state.json");

// In-memory cache — loaded once, mutated in place, persisted on writes
let cachedState: AppState | null = null;

export function loadState(): AppState {
	if (cachedState) return cachedState;
	try {
		cachedState = JSON.parse(readFileSync(statePath, "utf-8"));
	} catch {
		cachedState = {};
	}
	return cachedState!;
}

export async function saveState(state: AppState) {
	cachedState = state;
	mkdirSync(stateDir, { recursive: true });
	await Bun.write(statePath, JSON.stringify(state, null, 2));
}
