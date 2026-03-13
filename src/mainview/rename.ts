import { state, dom, refs } from "./state";
import { refreshFileTree } from "./fileTree";

export function startInlineRename(renamePath: string) {
	// Find the tree item for this file
	const item = dom.fileTree.querySelector(`.tree-item[data-file-path="${CSS.escape(renamePath)}"]`) as HTMLElement | null;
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

		const result = await refs.electrobun!.rpc!.request.renameFile({ oldPath: renamePath, newName });
		if (result.success && result.newPath) {
			// If this was the currently open file, update the path
			if (state.currentFilePath === renamePath) {
				state.currentFilePath = result.newPath;
				if (state.currentFolderPath && result.newPath.startsWith(state.currentFolderPath)) {
					dom.filePath.textContent = result.newPath.slice(state.currentFolderPath.length + 1);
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

export function showToast(message: string) {
	const existing = document.querySelector(".toast");
	if (existing) existing.remove();

	const toast = document.createElement("div");
	toast.className = "toast";
	toast.textContent = message;
	document.body.appendChild(toast);
	setTimeout(() => toast.remove(), 3000);
}
