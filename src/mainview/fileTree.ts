import type { FileTreeNode } from "../shared/types";
import { CHEVRON_DOWN, CHEVRON_RIGHT, FILE_ICON } from "./icons";
import { state, dom, refs } from "./state";
import { selectFile } from "./editor";

export function collectDirs(nodes: FileTreeNode[]) {
	collectDirsInto(nodes, state.expandedDirs);
}

export function collectDirsInto(nodes: FileTreeNode[], target: Set<string>) {
	for (const node of nodes) {
		if (node.isDir) {
			target.add(node.path);
			if (node.children) collectDirsInto(node.children, target);
		}
	}
}

export function renderFileTree(nodes: FileTreeNode[]) {
	dom.fileTree.innerHTML = "";
	if (nodes.length === 0) {
		dom.fileTree.innerHTML = '<p class="empty-state">No .md files found</p>';
		return;
	}
	renderNodes(nodes, dom.fileTree, 0);
}

function renderNodes(nodes: FileTreeNode[], container: HTMLElement, depth: number) {
	for (const node of nodes) {
		const item = document.createElement("div");
		item.className = `tree-item${node.isDir ? " dir" : ""}${node.path === state.currentFilePath ? " active" : ""}`;
		item.style.paddingLeft = `${12 + depth * 16}px`;

		const icon = document.createElement("span");
		icon.className = "tree-icon";

		if (node.isDir) {
			const isExpanded = state.expandedDirs.has(node.path);
			icon.innerHTML = isExpanded ? CHEVRON_DOWN : CHEVRON_RIGHT;
			item.appendChild(icon);

			const label = document.createElement("span");
			label.textContent = node.name;
			item.appendChild(label);

			container.appendChild(item);

			const childContainer = document.createElement("div");
			childContainer.className = `tree-children${isExpanded ? " expanded" : ""}`;

			item.addEventListener("click", () => {
				if (state.expandedDirs.has(node.path)) {
					state.expandedDirs.delete(node.path);
				} else {
					state.expandedDirs.add(node.path);
				}
				icon.innerHTML = state.expandedDirs.has(node.path) ? CHEVRON_DOWN : CHEVRON_RIGHT;
				childContainer.classList.toggle("expanded");
			});

			item.addEventListener("contextmenu", (e) => {
				e.preventDefault();
				refs.electrobun!.rpc!.send.showFolderContextMenu({ folderPath: node.path });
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
				refs.electrobun!.rpc!.send.showFileContextMenu({ filePath: node.path });
			});
			item.dataset.filePath = node.path;
			container.appendChild(item);
		}
	}
}

export async function refreshFileTree() {
	if (!state.currentFolderPath) return;
	const tree = await refs.electrobun!.rpc!.request.getFileTree({ path: state.currentFolderPath });
	// Prune stale entries then add current dirs
	const currentDirs = new Set<string>();
	collectDirsInto(tree, currentDirs);
	for (const dir of state.expandedDirs) {
		if (!currentDirs.has(dir)) state.expandedDirs.delete(dir);
	}
	renderFileTree(tree);
}
