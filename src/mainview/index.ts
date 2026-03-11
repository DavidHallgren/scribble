import Electrobun, { Electroview } from "electrobun/view";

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
		};
	};
};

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

let currentFilePath: string | null = null;
let currentFolderPath: string | null = null;
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
let isDirty = false;

// Track expanded directories
const expandedDirs = new Set<string>();

async function openFolder() {
	const result = await electrobun.rpc!.request.openFolder({});
	if (!result) return;

	currentFolderPath = result.path;
	currentFilePath = null;
	isDirty = false;

	// Show folder name
	const parts = result.path.split("/");
	folderName.textContent = parts[parts.length - 1];
	folderName.style.display = "block";
	reloadFolderBtn.style.display = "flex";

	// Reset editor
	editorEmpty.style.display = "flex";
	editorActive.style.display = "none";

	// Expand all directories by default
	expandedDirs.clear();
	collectDirs(result.tree);

	renderFileTree(result.tree);
}

function collectDirs(nodes: FileTreeNode[]) {
	for (const node of nodes) {
		if (node.isDir) {
			expandedDirs.add(node.path);
			if (node.children) collectDirs(node.children);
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
			icon.innerHTML = isExpanded
				? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>'
				: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';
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
				// Re-render the icon and children visibility
				icon.innerHTML = expandedDirs.has(node.path)
					? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>'
					: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';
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
			icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 13H8"/><path d="M16 17H8"/><path d="M16 13h-2"/></svg>';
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
	document.querySelectorAll(".tree-item").forEach((el) => el.classList.remove("active"));
	fileTree.querySelector<HTMLElement>(`.tree-item[data-file-path="${CSS.escape(path)}"]`)?.classList.add("active");

	fileContent.focus();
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
	collectDirs(tree);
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

	const parts = result.path.split("/");
	folderName.textContent = parts[parts.length - 1];
	folderName.style.display = "block";
	reloadFolderBtn.style.display = "flex";

	expandedDirs.clear();
	await refreshFileTree();
}

// Auto-save on changes
fileContent.addEventListener("input", scheduleSave);

// Support tab key in textarea
fileContent.addEventListener("keydown", (e) => {
	if (e.key === "Tab") {
		e.preventDefault();
		const start = fileContent.selectionStart;
		const end = fileContent.selectionEnd;
		fileContent.value =
			fileContent.value.substring(0, start) + "\t" + fileContent.value.substring(end);
		fileContent.selectionStart = fileContent.selectionEnd = start + 1;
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
