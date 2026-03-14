import Electrobun, { Electroview } from "electrobun/view";
import { RefreshCw, FolderOpen } from "lucide";
import type { ScribbleRPC } from "../shared/types";
import { iconSvg } from "./icons";
import { state, dom, initRefs } from "./state";
import { renderFileTree, refreshFileTree } from "./fileTree";
import { selectFile, saveCurrentFile, scheduleSave } from "./editor";
import { startInlineRename } from "./rename";
import { initSidebarResize } from "./sidebarResize";
import { openSettingsModal, applyAccentColor, applyColorMode } from "./settings";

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
				dom.fileContent.style.fontSize = size + "rem";
			},
			openSettings: () => {
				openSettingsModal();
			},
		},
	},
});

const electrobun = new Electrobun.Electroview({ rpc });
initRefs(electrobun);

// Set button icons
dom.reloadFolderBtn.innerHTML = iconSvg(RefreshCw, 16);
dom.openFolderBtn.innerHTML = iconSvg(FolderOpen, 16);

function showFolderHeader(name: string) {
	dom.folderName.textContent = name;
	dom.folderName.style.display = "block";
	dom.reloadFolderBtn.style.display = "flex";
}

async function openFolder() {
	const result = await electrobun.rpc!.request.openFolder({});
	if (!result) return;

	state.currentFolderPath = result.path;
	state.currentFilePath = null;
	state.isDirty = false;

	showFolderHeader(result.path.split("/").at(-1)!);

	// Reset editor
	dom.editorEmpty.style.display = "flex";
	dom.editorActive.style.display = "none";

	// Start with all directories collapsed
	state.expandedDirs.clear();

	renderFileTree(result.tree);
}

async function loadLastFolder() {
	const result = await electrobun.rpc!.request.getLastFolder({});
	if (!result) return;

	state.currentFolderPath = result.path;
	showFolderHeader(result.path.split("/").at(-1)!);

	state.expandedDirs.clear();
	await refreshFileTree();
}

// Auto-save on changes
dom.fileContent.addEventListener("input", scheduleSave);

// Support tab key in textarea
dom.fileContent.addEventListener("keydown", (e) => {
	if (e.key === "Tab") {
		e.preventDefault();
		dom.fileContent.setRangeText("\t", dom.fileContent.selectionStart, dom.fileContent.selectionEnd, "end");
		scheduleSave();
	}
});

// Open folder button
dom.openFolderBtn.addEventListener("click", openFolder);

// Reload folder button
dom.reloadFolderBtn.addEventListener("click", refreshFileTree);

// Right-click on file tree background to create file in root folder
dom.fileTree.addEventListener("contextmenu", (e) => {
	if (state.currentFolderPath && e.target === dom.fileTree) {
		e.preventDefault();
		electrobun.rpc!.send.showFolderContextMenu({ folderPath: state.currentFolderPath });
	}
});

// Restore last opened folder on startup
loadLastFolder();

// Restore preferences in parallel
Promise.all([
	electrobun.rpc!.request.getFontSize({}),
	electrobun.rpc!.request.getAccentColor({}),
	electrobun.rpc!.request.getColorMode({}),
	electrobun.rpc!.request.getSidebarWidth({}),
]).then(([{ size }, { color }, { mode }, { width }]) => {
	dom.fileContent.style.fontSize = size + "rem";
	applyAccentColor(color);
	state.colorMode = mode;
	applyColorMode(mode);
	dom.app.style.setProperty("--sidebar-width", width + "px");
});

// Re-apply when system preference changes (matters when mode is "system")
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
	if (state.colorMode === "system") {
		applyColorMode("system");
	}
});

// Initialize sidebar drag-resize
initSidebarResize();
