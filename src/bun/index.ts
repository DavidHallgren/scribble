import Electrobun from "electrobun/bun";
import {
	ApplicationMenu,
	BrowserView,
	BrowserWindow,
	ContextMenu,
	Utils,
} from "electrobun/bun";
import { join, dirname } from "path";
import { readFileSync, existsSync, renameSync } from "fs";
import type { ScribbleRPC } from "../shared/types";
import { buildFileTree } from "./fileTree";
import { loadState, saveState, DEFAULT_FONT_SIZE, DEFAULT_SIDEBAR_WIDTH, DEFAULT_ACCENT_COLOR, DEFAULT_COLOR_MODE } from "./state";

// Context menu action constants
const ACTION_NEW_FILE = "new-file";
const ACTION_RENAME_FILE = "rename-file";

const scribbleRPC = BrowserView.defineRPC<ScribbleRPC>({
	maxRequestTime: 10000,
	handlers: {
		requests: {
			openFolder: async () => {
				const paths = await Utils.openFileDialog({
					startingFolder: Utils.paths.home,
					canChooseFiles: false,
					canChooseDirectory: true,
					allowsMultipleSelection: false,
				});

				if (paths[0] && paths[0] !== "") {
					const tree = buildFileTree(paths[0]);
					const state = loadState();
					state.lastFolder = paths[0];
					await saveState(state);
					return { path: paths[0], tree };
				}
				return null;
			},
			getFileTree: ({ path }) => {
				return buildFileTree(path);
			},
			readFile: ({ path }) => {
				const content = readFileSync(path, "utf-8");
				return { content };
			},
			saveFile: async ({ path, content }) => {
				await Bun.write(path, content);
				return { success: true };
			},
			renameFile: ({ oldPath, newName }) => {
				// Ensure .md extension
				const finalName = newName.endsWith(".md") ? newName : `${newName}.md`;
				const dir = dirname(oldPath);
				const newPath = join(dir, finalName);

				if (existsSync(newPath) && newPath !== oldPath) {
					return { success: false, error: `"${finalName}" already exists in this folder.` };
				}

				try {
					renameSync(oldPath, newPath);
					return { success: true, newPath };
				} catch {
					return { success: false, error: "Failed to rename file." };
				}
			},
			getLastFolder: () => {
				const state = loadState();
				if (state.lastFolder && existsSync(state.lastFolder)) {
					const tree = buildFileTree(state.lastFolder);
					return { path: state.lastFolder, tree };
				}
				return null;
			},
			getFontSize: () => {
				const state = loadState();
				return { size: state.fontSize ?? DEFAULT_FONT_SIZE };
			},
			setFontSize: async ({ size }) => {
				const state = loadState();
				state.fontSize = size;
				await saveState(state);
				return { size };
			},
			getSidebarWidth: () => {
				const state = loadState();
				return { width: state.sidebarWidth ?? DEFAULT_SIDEBAR_WIDTH };
			},
			setSidebarWidth: async ({ width }) => {
				const state = loadState();
				state.sidebarWidth = width;
				await saveState(state);
				return { width };
			},
			getAccentColor: () => {
				const state = loadState();
				return { color: state.accentColor ?? DEFAULT_ACCENT_COLOR };
			},
			setAccentColor: async ({ color }) => {
				const state = loadState();
				state.accentColor = color;
				await saveState(state);
				return { color };
			},
			getColorMode: () => {
				const state = loadState();
				return { mode: state.colorMode ?? DEFAULT_COLOR_MODE };
			},
			setColorMode: async ({ mode }) => {
				const state = loadState();
				state.colorMode = mode;
				await saveState(state);
				return { mode };
			},
		},
		messages: {
			showFolderContextMenu: ({ folderPath }) => {
				ContextMenu.showContextMenu([
					{
						label: "New File",
						action: ACTION_NEW_FILE,
						data: { folderPath },
					},
				]);
			},
			showFileContextMenu: ({ filePath }) => {
				ContextMenu.showContextMenu([
					{
						label: "Rename",
						action: ACTION_RENAME_FILE,
						data: { filePath },
					},
				]);
			},
		},
	},
});

ApplicationMenu.setApplicationMenu([
	{
		submenu: [
			{ label: "Settings...", action: "open-settings", accelerator: "CmdOrCtrl+," },
			{ type: "separator" },
			{ label: "Quit", role: "quit", accelerator: "CmdOrCtrl+Q" },
		],
	},
	{
		label: "Edit",
		submenu: [
			{ role: "undo" },
			{ role: "redo" },
			{ type: "separator" },
			{ role: "cut" },
			{ role: "copy" },
			{ role: "paste" },
			{ role: "selectAll" },
		],
	},
	{
		label: "View",
		submenu: [
			{ label: "Increase Font Size", accelerator: "CmdOrCtrl+Plus", action: "increase-font-size" },
			{ label: "Decrease Font Size", accelerator: "CmdOrCtrl+-", action: "decrease-font-size" },
		],
	},
]);

const defaultFrame = { x: 200, y: 200, width: 1100, height: 750 };
const savedFrame = loadState().windowFrame ?? defaultFrame;

const mainWindow = new BrowserWindow({
	title: "Scribble",
	url: "views://mainview/index.html",
	rpc: scribbleRPC,
	frame: savedFrame,
});

// Persist window frame on move/resize with debounce
let frameDebounce: ReturnType<typeof setTimeout> | null = null;
function persistWindowFrame() {
	if (frameDebounce) clearTimeout(frameDebounce);
	frameDebounce = setTimeout(async () => {
		const frame = mainWindow.getFrame();
		const state = loadState();
		state.windowFrame = frame;
		await saveState(state);
	}, 500);
}

mainWindow.on("resize", persistWindowFrame);
mainWindow.on("move", persistWindowFrame);

Electrobun.events.on("context-menu-clicked", async (e) => {
	const data = (e.data as any).data;

	if (e.data.action === ACTION_NEW_FILE) {
		const folderPath = data?.folderPath;
		if (!folderPath) return;

		let name = "untitled.md";
		let counter = 1;
		while (existsSync(join(folderPath, name))) {
			name = `untitled-${counter}.md`;
			counter++;
		}

		const filePath = join(folderPath, name);
		await Bun.write(filePath, "");
		mainWindow.webview.rpc.send.fileCreated({ filePath });
	} else if (e.data.action === ACTION_RENAME_FILE) {
		const filePath = data?.filePath;
		if (!filePath) return;
		mainWindow.webview.rpc.send.triggerRename({ filePath });
	}
});

Electrobun.events.on("application-menu-clicked", (e) => {
	if (e.data.action === "open-folder") {
		mainWindow.webview.rpc.send.triggerOpenFolder({});
	} else if (e.data.action === "save") {
		mainWindow.webview.rpc.send.triggerSave({});
	} else if (e.data.action === "open-settings") {
		mainWindow.webview.rpc.send.openSettings({});
	} else if (e.data.action === "increase-font-size" || e.data.action === "decrease-font-size") {
		const state = loadState();
		let size = state.fontSize ?? DEFAULT_FONT_SIZE;
		size += e.data.action === "increase-font-size" ? 0.1 : -0.1;
		size = Math.round(Math.max(0.5, Math.min(2.0, size)) * 10) / 10;
		state.fontSize = size;
		saveState(state);
		mainWindow.webview.rpc.send.setFontSize({ size });
	}
});

console.log("Scribble started!");
