import Electrobun, { Electroview } from "electrobun/view";
import { ChevronDown, ChevronRight, File, RefreshCw, FolderOpen } from "lucide";
import type { IconNode } from "lucide";

function iconSvg(node: IconNode, size = 14): string {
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

type FileTreeNode = {
	name: string;
	path: string;
	isDir: boolean;
	children?: FileTreeNode[];
};

type ScribbleRPC = {
	bun: {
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
	};
	webview: {
		requests: {};
		messages: {
			triggerSave: {};
			triggerOpenFolder: {};
			fileCreated: { filePath: string };
			triggerRename: { filePath: string };
			setFontSize: { size: number };
		};
	};
};

const CHEVRON_DOWN = iconSvg(ChevronDown);
const CHEVRON_RIGHT = iconSvg(ChevronRight);
const FILE_ICON = iconSvg(File);

const rpc = Electroview.defineRPC<ScribbleRPC>({
	maxRequestTime: 30000,
	handlers: {
		requests: {},
		messages: {
			triggerSave: () => {
				saveCurrentFile();
			},
			triggerOpenFolder: () => {
				openFolder();
			},
			fileCreated: async ({ filePath }) => {
				await refreshFileTree();
				await selectFile(filePath);
			},
			triggerRename: ({ filePath: renamePath }) => {
				startInlineRename(renamePath);
			},
			setFontSize: ({ size }) => {
				fileContent.style.fontSize = size + "rem";
			},
		},
	},
});

const electrobun = new Electrobun.Electroview({ rpc });

// DOM elements
const fileTree = document.getElementById("file-tree") as HTMLDivElement;
const folderName = document.getElementById("folder-name") as HTMLDivElement;
const editorEmpty = document.getElementById("editor-empty") as HTMLDivElement;
const editorActive = document.getElementById("editor-active") as HTMLDivElement;
const filePath = document.getElementById("file-path") as HTMLSpanElement;
const fileContent = document.getElementById("file-content") as HTMLTextAreaElement;
const saveIndicator = document.getElementById("save-indicator") as HTMLSpanElement;
const openFolderBtn = document.getElementById("open-folder-btn") as HTMLButtonElement;
const reloadFolderBtn = document.getElementById("reload-folder-btn") as HTMLButtonElement;

// Set button icons
reloadFolderBtn.innerHTML = iconSvg(RefreshCw, 16);
openFolderBtn.innerHTML = iconSvg(FolderOpen, 16);

let currentFilePath: string | null = null;
let currentFolderPath: string | null = null;
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
let isDirty = false;
let activeTreeItem: HTMLElement | null = null;

// Track expanded directories
const expandedDirs = new Set<string>();

function showFolderHeader(name: string) {
	folderName.textContent = name;
	folderName.style.display = "block";
	reloadFolderBtn.style.display = "flex";
}

async function openFolder() {
	const result = await electrobun.rpc!.request.openFolder({});
	if (!result) return;

	currentFolderPath = result.path;
	currentFilePath = null;
	isDirty = false;

	showFolderHeader(result.path.split("/").at(-1)!);

	// Reset editor
	editorEmpty.style.display = "flex";
	editorActive.style.display = "none";

	// Start with all directories collapsed
	expandedDirs.clear();

	renderFileTree(result.tree);
}

function collectDirs(nodes: FileTreeNode[]) {
	collectDirsInto(nodes, expandedDirs);
}

function collectDirsInto(nodes: FileTreeNode[], target: Set<string>) {
	for (const node of nodes) {
		if (node.isDir) {
			target.add(node.path);
			if (node.children) collectDirsInto(node.children, target);
		}
	}
}

function renderFileTree(nodes: FileTreeNode[]) {
	fileTree.innerHTML = "";
	if (nodes.length === 0) {
		fileTree.innerHTML = '<p class="empty-state">No .md files found</p>';
		return;
	}
	renderNodes(nodes, fileTree, 0);
}

function renderNodes(nodes: FileTreeNode[], container: HTMLElement, depth: number) {
	for (const node of nodes) {
		const item = document.createElement("div");
		item.className = `tree-item${node.isDir ? " dir" : ""}${node.path === currentFilePath ? " active" : ""}`;
		item.style.paddingLeft = `${12 + depth * 16}px`;

		const icon = document.createElement("span");
		icon.className = "tree-icon";

		if (node.isDir) {
			const isExpanded = expandedDirs.has(node.path);
			icon.innerHTML = isExpanded ? CHEVRON_DOWN : CHEVRON_RIGHT;
			item.appendChild(icon);

			const label = document.createElement("span");
			label.textContent = node.name;
			item.appendChild(label);

			container.appendChild(item);

			const childContainer = document.createElement("div");
			childContainer.className = `tree-children${isExpanded ? " expanded" : ""}`;

			item.addEventListener("click", () => {
				if (expandedDirs.has(node.path)) {
					expandedDirs.delete(node.path);
				} else {
					expandedDirs.add(node.path);
				}
				icon.innerHTML = expandedDirs.has(node.path) ? CHEVRON_DOWN : CHEVRON_RIGHT;
				childContainer.classList.toggle("expanded");
			});

			item.addEventListener("contextmenu", (e) => {
				e.preventDefault();
				electrobun.rpc!.send.showFolderContextMenu({ folderPath: node.path });
			});

			if (node.children) {
				renderNodes(node.children, childContainer, depth + 1);
			}
			container.appendChild(childContainer);
		} else {
			icon.innerHTML = FILE_ICON;
			item.appendChild(icon);

			const label = document.createElement("span");
			label.textContent = node.name;
			item.appendChild(label);

			item.addEventListener("click", () => selectFile(node.path));
			item.addEventListener("contextmenu", (e) => {
				e.preventDefault();
				electrobun.rpc!.send.showFileContextMenu({ filePath: node.path });
			});
			item.dataset.filePath = node.path;
			container.appendChild(item);
		}
	}
}

async function selectFile(path: string) {
	// Save current file first if dirty
	if (isDirty && currentFilePath) {
		await saveCurrentFile();
	}

	const result = await electrobun.rpc!.request.readFile({ path });
	currentFilePath = path;
	isDirty = false;

	// Show relative path from folder
	if (currentFolderPath && path.startsWith(currentFolderPath)) {
		filePath.textContent = path.slice(currentFolderPath.length + 1);
	} else {
		filePath.textContent = path;
	}

	fileContent.value = result.content;
	saveIndicator.textContent = "";
	saveIndicator.className = "save-indicator";

	editorEmpty.style.display = "none";
	editorActive.style.display = "flex";

	// Update active state in tree
	if (activeTreeItem) activeTreeItem.classList.remove("active");
	activeTreeItem = fileTree.querySelector<HTMLElement>(`.tree-item[data-file-path="${CSS.escape(path)}"]`);
	activeTreeItem?.classList.add("active");

	fileContent.setSelectionRange(0, 0);
	fileContent.focus();
	fileContent.scrollTop = 0;
}

async function saveCurrentFile() {
	if (!currentFilePath) return;
	if (saveTimeout) clearTimeout(saveTimeout);
	saveTimeout = null;

	await electrobun.rpc!.request.saveFile({
		path: currentFilePath,
		content: fileContent.value,
	});

	isDirty = false;
	saveIndicator.textContent = "Saved";
	saveIndicator.className = "save-indicator";

	setTimeout(() => {
		if (!isDirty) saveIndicator.textContent = "";
	}, 1500);
}

function scheduleSave() {
	isDirty = true;
	saveIndicator.textContent = "Unsaved";
	saveIndicator.className = "save-indicator unsaved";

	if (saveTimeout) clearTimeout(saveTimeout);
	saveTimeout = setTimeout(() => saveCurrentFile(), 500);
}

function startInlineRename(renamePath: string) {
	// Find the tree item for this file
	const item = fileTree.querySelector(`.tree-item[data-file-path="${CSS.escape(renamePath)}"]`) as HTMLElement | null;
	if (!item) return;

	const label = item.querySelector("span:last-child") as HTMLSpanElement;
	if (!label) return;

	const currentName = label.textContent || "";
	const nameWithoutExt = currentName.endsWith(".md") ? currentName.slice(0, -3) : currentName;

	// Replace label with input
	const input = document.createElement("input");
	input.type = "text";
	input.className = "rename-input";
	input.value = nameWithoutExt;
	label.replaceWith(input);
	input.focus();
	input.select();

	let committed = false;

	async function commitRename() {
		if (committed) return;
		committed = true;

		const newName = input.value.trim();
		if (!newName || newName === nameWithoutExt) {
			// Cancelled or unchanged — restore label
			const restored = document.createElement("span");
			restored.textContent = currentName;
			input.replaceWith(restored);
			return;
		}

		const result = await electrobun.rpc!.request.renameFile({ oldPath: renamePath, newName });
		if (result.success && result.newPath) {
			// If this was the currently open file, update the path
			if (currentFilePath === renamePath) {
				currentFilePath = result.newPath;
				if (currentFolderPath && result.newPath.startsWith(currentFolderPath)) {
					filePath.textContent = result.newPath.slice(currentFolderPath.length + 1);
				}
			}
			await refreshFileTree();
		} else {
			// Show error and restore
			const restored = document.createElement("span");
			restored.textContent = currentName;
			input.replaceWith(restored);
			if (result.error) {
				showToast(result.error);
			}
		}
	}

	input.addEventListener("keydown", (e) => {
		if (e.key === "Enter") {
			e.preventDefault();
			commitRename();
		} else if (e.key === "Escape") {
			committed = true;
			const restored = document.createElement("span");
			restored.textContent = currentName;
			input.replaceWith(restored);
		}
	});

	input.addEventListener("blur", () => commitRename());
}

async function refreshFileTree() {
	if (!currentFolderPath) return;
	const tree = await electrobun.rpc!.request.getFileTree({ path: currentFolderPath });
	// Prune stale entries then add current dirs
	const currentDirs = new Set<string>();
	collectDirsInto(tree, currentDirs);
	for (const dir of expandedDirs) {
		if (!currentDirs.has(dir)) expandedDirs.delete(dir);
	}
	renderFileTree(tree);
}

function showToast(message: string) {
	const existing = document.querySelector(".toast");
	if (existing) existing.remove();

	const toast = document.createElement("div");
	toast.className = "toast";
	toast.textContent = message;
	document.body.appendChild(toast);
	setTimeout(() => toast.remove(), 3000);
}

async function loadLastFolder() {
	const result = await electrobun.rpc!.request.getLastFolder({});
	if (!result) return;

	currentFolderPath = result.path;
	showFolderHeader(result.path.split("/").at(-1)!);

	expandedDirs.clear();
	await refreshFileTree();
}

// Auto-save on changes
fileContent.addEventListener("input", scheduleSave);

// Support tab key in textarea
fileContent.addEventListener("keydown", (e) => {
	if (e.key === "Tab") {
		e.preventDefault();
		fileContent.setRangeText("\t", fileContent.selectionStart, fileContent.selectionEnd, "end");
		scheduleSave();
	}
});

// Open folder button
openFolderBtn.addEventListener("click", openFolder);

// Reload folder button
reloadFolderBtn.addEventListener("click", refreshFileTree);

// Right-click on file tree background to create file in root folder
fileTree.addEventListener("contextmenu", (e) => {
	if (currentFolderPath && e.target === fileTree) {
		e.preventDefault();
		electrobun.rpc!.send.showFolderContextMenu({ folderPath: currentFolderPath });
	}
});

// Restore last opened folder on startup
loadLastFolder();

// Restore font size preference
electrobun.rpc!.request.getFontSize({}).then(({ size }) => {
	fileContent.style.fontSize = size + "rem";
});

// Restore sidebar width preference
const appEl = document.querySelector(".app") as HTMLElement;
electrobun.rpc!.request.getSidebarWidth({}).then(({ width }) => {
	appEl.style.setProperty("--sidebar-width", width + "px");
});

// Sidebar drag-resize
const SIDEBAR_MIN = 180;
const SIDEBAR_MAX = 500;
const resizeHandle = document.querySelector(".sidebar-resize-handle") as HTMLDivElement;

resizeHandle.addEventListener("mousedown", (e) => {
	e.preventDefault();
	const startX = e.clientX;
	const sidebar = document.querySelector(".sidebar") as HTMLElement;
	const startWidth = sidebar.getBoundingClientRect().width;

	resizeHandle.classList.add("dragging");
	document.body.style.cursor = "col-resize";
	document.body.style.setProperty("-webkit-user-select", "none");
	document.body.style.userSelect = "none";

	function onMouseMove(e: MouseEvent) {
		const newWidth = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, startWidth + e.clientX - startX));
		appEl.style.setProperty("--sidebar-width", newWidth + "px");
	}

	function onMouseUp() {
		document.removeEventListener("mousemove", onMouseMove);
		document.removeEventListener("mouseup", onMouseUp);
		resizeHandle.classList.remove("dragging");
		document.body.style.cursor = "";
		document.body.style.removeProperty("-webkit-user-select");
		document.body.style.userSelect = "";

		const finalWidth = Math.round((document.querySelector(".sidebar") as HTMLElement).getBoundingClientRect().width);
		electrobun.rpc!.request.setSidebarWidth({ width: finalWidth });
	}

	document.addEventListener("mousemove", onMouseMove);
	document.addEventListener("mouseup", onMouseUp);
});
