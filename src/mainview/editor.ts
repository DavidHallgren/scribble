import { state, dom, refs } from "./state";

export async function selectFile(path: string) {
	// Save current file first if dirty
	if (state.isDirty && state.currentFilePath) {
		await saveCurrentFile();
	}

	const result = await refs.electrobun!.rpc!.request.readFile({ path });
	state.currentFilePath = path;
	state.isDirty = false;

	// Show relative path from folder
	if (state.currentFolderPath && path.startsWith(state.currentFolderPath)) {
		dom.filePath.textContent = path.slice(state.currentFolderPath.length + 1);
	} else {
		dom.filePath.textContent = path;
	}

	dom.fileContent.value = result.content;
	dom.saveIndicator.textContent = "";
	dom.saveIndicator.className = "save-indicator";

	dom.editorEmpty.style.display = "none";
	dom.editorActive.style.display = "flex";

	// Update active state in tree
	if (state.activeTreeItem) state.activeTreeItem.classList.remove("active");
	state.activeTreeItem = dom.fileTree.querySelector<HTMLElement>(`.tree-item[data-file-path="${CSS.escape(path)}"]`);
	state.activeTreeItem?.classList.add("active");

	dom.fileContent.setSelectionRange(0, 0);
	dom.fileContent.focus();
	dom.fileContent.scrollTop = 0;
}

export async function saveCurrentFile() {
	if (!state.currentFilePath) return;
	if (state.saveTimeout) clearTimeout(state.saveTimeout);
	state.saveTimeout = null;

	await refs.electrobun!.rpc!.request.saveFile({
		path: state.currentFilePath,
		content: dom.fileContent.value,
	});

	state.isDirty = false;
	dom.saveIndicator.textContent = "Saved";
	dom.saveIndicator.className = "save-indicator";

	setTimeout(() => {
		if (!state.isDirty) dom.saveIndicator.textContent = "";
	}, 1500);
}

export function scheduleSave() {
	state.isDirty = true;
	dom.saveIndicator.textContent = "Unsaved";
	dom.saveIndicator.className = "save-indicator unsaved";

	if (state.saveTimeout) clearTimeout(state.saveTimeout);
	state.saveTimeout = setTimeout(() => saveCurrentFile(), 500);
}
