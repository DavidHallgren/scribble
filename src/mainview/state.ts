import Electrobun, { Electroview } from "electrobun/view";
import type { ScribbleRPC, ColorMode } from "../shared/types";

type TypedElectroview = InstanceType<typeof Electrobun.Electroview<ReturnType<typeof Electroview.defineRPC<ScribbleRPC>>>>;

export const state = {
	currentFilePath: null as string | null,
	currentFolderPath: null as string | null,
	saveTimeout: null as ReturnType<typeof setTimeout> | null,
	isDirty: false,
	activeTreeItem: null as HTMLElement | null,
	expandedDirs: new Set<string>(),
	colorMode: "system" as ColorMode,
};

// DOM elements
export const dom = {
	fileTree: document.getElementById("file-tree") as HTMLDivElement,
	folderName: document.getElementById("folder-name") as HTMLDivElement,
	editorEmpty: document.getElementById("editor-empty") as HTMLDivElement,
	editorActive: document.getElementById("editor-active") as HTMLDivElement,
	filePath: document.getElementById("file-path") as HTMLSpanElement,
	fileContent: document.getElementById("file-content") as HTMLTextAreaElement,
	saveIndicator: document.getElementById("save-indicator") as HTMLSpanElement,
	openFolderBtn: document.getElementById("open-folder-btn") as HTMLButtonElement,
	reloadFolderBtn: document.getElementById("reload-folder-btn") as HTMLButtonElement,
	app: document.querySelector(".app") as HTMLElement,
};

// RPC and Electrobun references — set during init
export const refs = {
	electrobun: null as TypedElectroview | null,
};

export function initRefs(electrobun: TypedElectroview) {
	refs.electrobun = electrobun;
}
