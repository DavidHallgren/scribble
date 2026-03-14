export type ColorMode = "light" | "dark" | "system";

export type FileTreeNode = {
	name: string;
	path: string;
	isDir: boolean;
	children?: FileTreeNode[];
};

// Shared RPC schema — used by both bun and webview entry points.
// The shape is identical whether wrapped in RPCSchema<> or not,
// since RPCSchema<T> resolves to T with defaults for missing fields.
export type ScribbleRPC = {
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
			getAccentColor: {
				params: {};
				response: { color: string };
			};
			setAccentColor: {
				params: { color: string };
				response: { color: string };
			};
			getColorMode: {
				params: {};
				response: { mode: ColorMode };
			};
			setColorMode: {
				params: { mode: ColorMode };
				response: { mode: ColorMode };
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
			openSettings: {};
		};
	};
};
