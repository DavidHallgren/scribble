import { dom, refs } from "./state";

const SIDEBAR_MIN = 180;
const SIDEBAR_MAX = 500;

export function initSidebarResize() {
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
			dom.app.style.setProperty("--sidebar-width", newWidth + "px");
		}

		function onMouseUp() {
			document.removeEventListener("mousemove", onMouseMove);
			document.removeEventListener("mouseup", onMouseUp);
			resizeHandle.classList.remove("dragging");
			document.body.style.cursor = "";
			document.body.style.removeProperty("-webkit-user-select");
			document.body.style.userSelect = "";

			const finalWidth = Math.round((document.querySelector(".sidebar") as HTMLElement).getBoundingClientRect().width);
			refs.electrobun!.rpc!.request.setSidebarWidth({ width: finalWidth });
		}

		document.addEventListener("mousemove", onMouseMove);
		document.addEventListener("mouseup", onMouseUp);
	});
}
