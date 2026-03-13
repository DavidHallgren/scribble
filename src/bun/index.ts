import Electrobun from "electrobun/bun";
import {
	ApplicationMenu,
	BrowserView,
	BrowserWindow,
	ContextMenu,
	Utils,
	type RPCSchema,
} from "electrobun/bun";
import { join, dirname } from "path";
import { readdirSync, readFileSync, existsSync, renameSync, mkdirSync } from "fs";

// Context menu action constants
const ACTION_NEW_FILE = "new-file";
const ACTION_RENAME_FILE = "rename-file";

// Persist state (last opened folder)
const stateDir = Utils.paths.userData;
const statePath = join(stateDir, "state.json");

type AppState = { lastFolder?: string; fontSize?: number; sidebarWidth?: number; windowFrame?: { x: number; y: number; width: number; height: number } };

function loadState(): AppState {
	try {
		return JSON.parse(readFileSync(statePath, "utf-8"));
	} catch {
		return {};
	}
}

async function saveState(state: AppState) {
	mkdirSync(stateDir, { recursive: true });
	await Bun.write(statePath, JSON.stringify(state, null, 2));
}

type FileTreeNode = {
	name: string;
	path: string;
	isDir: boolean;
	children?: FileTreeNode[];
};

type ScribbleRPC = {
	bun: RPCSchema<{
		requests: {
			openFolder: {
				params: {};
				response: { path: string; tree: FileTreeNode[] } | null;
			};
			getFileTree: {
				params: { path: string };
				response: FileTreeNode[];
			};
			readFile: {
				params: { path: string };
				response: { content: string };
			};
			saveFile: {
				params: { path: string; content: string };
				response: { success: boolean };
			};
			renameFile: {
				params: { oldPath: string; newName: string };
				response: { success: boolean; newPath?: string; error?: string };
			};
			getLastFolder: {
				params: {};
				response: { path: string; tree: FileTreeNode[] } | null;
			};
			getFontSize: {
				params: {};
				response: { size: number };
			};
			setFontSize: {
				params: { size: number };
				response: { size: number };
			};
			getSidebarWidth: {
				params: {};
				response: { width: number };
			};
			setSidebarWidth: {
				params: { width: number };
				response: { width: number };
			};
		};
		messages: {
			showFolderContextMenu: { folderPath: string };
			showFileContextMenu: { filePath: string };
		};
	}>;
	webview: RPCSchema<{
		requests: {};
		messages: {
			triggerSave: {};
			triggerOpenFolder: {};
			fileCreated: { filePath: string };
			triggerRename: { filePath: string };
			setFontSize: { size: number };
		};
	}>;
};

function buildFileTree(dirPath: string): FileTreeNode[] {
	const entries = readdirSync(dirPath, { withFileTypes: true });
	const nodes: FileTreeNode[] = [];

	for (const entry of entries) {
		if (entry.name.startsWith(".")) continue;

		const fullPath = join(dirPath, entry.name);

		if (entry.isDirectory()) {
			const children = buildFileTree(fullPath);
			nodes.push({
				name: entry.name,
				path: fullPath,
				isDir: true,
				children,
			});
		} else if (entry.name.endsWith(".md")) {
			nodes.push({
				name: entry.name,
				path: fullPath,
				isDir: false,
			});
		}
	}

	// Sort: directories first, then files, alphabetically within each group
	nodes.sort((a, b) => {
		if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
		return a.name.localeCompare(b.name);
	});

	return nodes;
}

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
					await saveState({ lastFolder: paths[0] });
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
				return { size: state.fontSize ?? 0.9 };
			},
			setFontSize: async ({ size }) => {
				const state = loadState();
				state.fontSize = size;
				await saveState(state);
				return { size };
			},
			getSidebarWidth: () => {
				const state = loadState();
				return { width: state.sidebarWidth ?? 260 };
			},
			setSidebarWidth: async ({ width }) => {
				const state = loadState();
				state.sidebarWidth = width;
				await saveState(state);
				return { width };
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
	} else if (e.data.action === "increase-font-size" || e.data.action === "decrease-font-size") {
		const state = loadState();
		let size = state.fontSize ?? 0.9;
		size += e.data.action === "increase-font-size" ? 0.1 : -0.1;
		size = Math.round(Math.max(0.5, Math.min(2.0, size)) * 10) / 10;
		state.fontSize = size;
		saveState(state);
		mainWindow.webview.rpc.send.setFontSize({ size });
	}
});

console.log("Scribble started!");
