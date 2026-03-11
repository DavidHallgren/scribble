import Electrobun from "electrobun/bun";
import {
	ApplicationMenu,
	BrowserView,
	BrowserWindow,
	ContextMenu,
	Utils,
	type RPCSchema,
} from "electrobun/bun";
import { join, basename, dirname } from "path";
import { readdirSync, statSync, readFileSync, existsSync, renameSync, mkdirSync } from "fs";

// Persist state (last opened folder)
const stateDir = Utils.paths.userData;
const statePath = join(stateDir, "state.json");

function loadState(): { lastFolder?: string } {
	if (!existsSync(statePath)) return {};
	try {
		return JSON.parse(readFileSync(statePath, "utf-8"));
	} catch {
		return {};
	}
}

async function saveState(state: { lastFolder?: string }) {
	if (!existsSync(stateDir)) mkdirSync(stateDir, { recursive: true });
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
			// Only include directories that contain .md files (directly or nested)
			if (children.length > 0) {
				nodes.push({
					name: entry.name,
					path: fullPath,
					isDir: true,
					children,
				});
			}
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
		},
		messages: {
			showFolderContextMenu: ({ folderPath }) => {
				ContextMenu.showContextMenu([
					{
						label: "New File",
						action: "new-file",
						data: { folderPath },
					},
				]);
			},
			showFileContextMenu: ({ filePath }) => {
				ContextMenu.showContextMenu([
					{
						label: "Rename",
						action: "rename-file",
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
]);

const mainWindow = new BrowserWindow({
	title: "Scribble",
	url: "views://mainview/index.html",
	rpc: scribbleRPC,
	frame: {
		width: 1100,
		height: 750,
		x: 200,
		y: 200,
	},
});

Electrobun.events.on("context-menu-clicked", async (e) => {
	const data = (e.data as any).data;

	if (e.data.action === "new-file") {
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
	} else if (e.data.action === "rename-file") {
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
	}
});

console.log("Scribble started!");
