import { join } from "path";
import { readdirSync } from "fs";
import type { FileTreeNode } from "../shared/types";

export function buildFileTree(dirPath: string): FileTreeNode[] {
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
