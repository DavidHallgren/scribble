import { Electroview } from "electrobun/view";
import { Sun, Moon, Monitor } from "lucide";
import type { ScribbleRPC, ColorMode } from "../shared/types";
import { state, dom, refs } from "./state";
import { iconSvg } from "./icons";

type RPC = ReturnType<typeof Electroview.defineRPC<ScribbleRPC>>;

export function applyAccentColor(color: string) {
	document.documentElement.style.setProperty("--accent", color);
}

export function applyColorMode(mode: ColorMode) {
	let resolved: "light" | "dark";
	if (mode === "system") {
		resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
	} else {
		resolved = mode === "dark" ? "dark" : "light";
	}
	document.documentElement.dataset.theme = resolved;
}

const PRESET_COLORS = [
	{ color: "#007aff", label: "Blue" },
	{ color: "#ff3b30", label: "Red" },
	{ color: "#ff9500", label: "Orange" },
	{ color: "#34c759", label: "Green" },
	{ color: "#af52de", label: "Purple" },
	{ color: "#ff2d55", label: "Pink" },
	{ color: "#5856d6", label: "Indigo" },
	{ color: "#64748b", label: "Slate" },
];

type Category = {
	id: string;
	label: string;
	render: (container: HTMLElement) => void;
};

let overlay: HTMLElement | null = null;

function closeSettingsModal() {
	if (overlay) {
		overlay.remove();
		overlay = null;
	}
}

export async function openSettingsModal() {
	if (overlay) return;

	const rpc = refs.electrobun!.rpc!;

	const [{ size: currentSize }, { color: currentColor }, { mode: currentColorMode }] = await Promise.all([
		rpc.request.getFontSize({}),
		rpc.request.getAccentColor({}),
		rpc.request.getColorMode({}),
	]);

	// Define categories — add more here in the future
	const categories: Category[] = [
		{
			id: "appearance",
			label: "Appearance",
			render: (container) => renderAppearance(container, { fontSize: currentSize, accentColor: currentColor, colorMode: currentColorMode }, rpc),
		},
	];

	overlay = document.createElement("div");
	overlay.className = "settings-overlay";
	overlay.addEventListener("click", (e) => {
		if (e.target === overlay) closeSettingsModal();
	});

	const panel = document.createElement("div");
	panel.className = "settings-panel";

	// Header
	const header = document.createElement("div");
	header.className = "settings-header";
	const title = document.createElement("h2");
	title.textContent = "Settings";
	const closeBtn = document.createElement("button");
	closeBtn.className = "settings-close";
	closeBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
	closeBtn.addEventListener("click", closeSettingsModal);
	header.appendChild(title);
	header.appendChild(closeBtn);
	panel.appendChild(header);

	// Body: sidebar nav + content
	const body = document.createElement("div");
	body.className = "settings-body";

	const nav = document.createElement("nav");
	nav.className = "settings-nav";

	const content = document.createElement("div");
	content.className = "settings-content";

	function selectCategory(cat: Category) {
		nav.querySelectorAll(".settings-nav-item").forEach((el) =>
			el.classList.toggle("active", (el as HTMLElement).dataset.id === cat.id),
		);
		content.innerHTML = "";
		cat.render(content);
	}

	for (const cat of categories) {
		const item = document.createElement("button");
		item.className = "settings-nav-item";
		item.dataset.id = cat.id;
		item.textContent = cat.label;
		item.addEventListener("click", () => selectCategory(cat));
		nav.appendChild(item);
	}

	body.appendChild(nav);
	body.appendChild(content);
	panel.appendChild(body);

	overlay.appendChild(panel);
	document.body.appendChild(overlay);

	// Select first category
	selectCategory(categories[0]);
}

type AppearanceSettings = { fontSize: number; accentColor: string; colorMode: ColorMode };

function renderAppearance(container: HTMLElement, settings: AppearanceSettings, rpc: RPC) {
	const { fontSize: currentSize, accentColor: currentColor, colorMode: currentColorMode } = settings;
	// Font Size section
	const fontSection = document.createElement("div");
	fontSection.className = "settings-section";
	const fontTitle = document.createElement("h3");
	fontTitle.textContent = "Font Size";
	fontSection.appendChild(fontTitle);

	const fontControl = document.createElement("div");
	fontControl.className = "settings-control";
	const slider = document.createElement("input");
	slider.type = "range";
	slider.min = "0.5";
	slider.max = "2.0";
	slider.step = "0.1";
	slider.value = String(currentSize);
	slider.className = "settings-slider";
	const sizeDisplay = document.createElement("span");
	sizeDisplay.className = "settings-value";
	sizeDisplay.textContent = currentSize.toFixed(1);
	let fontSizeTimer: ReturnType<typeof setTimeout> | null = null;
	slider.addEventListener("input", () => {
		const size = parseFloat(slider.value);
		sizeDisplay.textContent = size.toFixed(1);
		dom.fileContent.style.fontSize = size + "rem";
		if (fontSizeTimer) clearTimeout(fontSizeTimer);
		fontSizeTimer = setTimeout(() => rpc.request.setFontSize({ size }), 500);
	});
	fontControl.appendChild(slider);
	fontControl.appendChild(sizeDisplay);
	fontSection.appendChild(fontControl);
	container.appendChild(fontSection);

	// Accent Color section
	const colorSection = document.createElement("div");
	colorSection.className = "settings-section";
	const colorTitle = document.createElement("h3");
	colorTitle.textContent = "Accent Color";
	colorSection.appendChild(colorTitle);

	const swatchContainer = document.createElement("div");
	swatchContainer.className = "settings-swatches";

	function setActiveColor(color: string) {
		applyAccentColor(color);
		rpc.request.setAccentColor({ color });
		swatchContainer.querySelectorAll(".color-swatch").forEach((el) => {
			el.classList.toggle("active", (el as HTMLElement).dataset.color === color);
		});
	}

	for (const preset of PRESET_COLORS) {
		const swatch = document.createElement("button");
		swatch.className = "color-swatch";
		if (preset.color === currentColor) swatch.classList.add("active");
		swatch.dataset.color = preset.color;
		swatch.style.background = preset.color;
		swatch.title = preset.label;
		swatch.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
		swatch.addEventListener("click", () => setActiveColor(preset.color));
		swatchContainer.appendChild(swatch);
	}

	colorSection.appendChild(swatchContainer);
	container.appendChild(colorSection);

	// Color Mode section
	const modeSection = document.createElement("div");
	modeSection.className = "settings-section";
	const modeTitle = document.createElement("h3");
	modeTitle.textContent = "Color Mode";
	modeSection.appendChild(modeTitle);

	const modeOptions = document.createElement("div");
	modeOptions.className = "color-mode-options";

	const modes: { value: ColorMode; label: string; icon: typeof Sun }[] = [
		{ value: "light", label: "Light", icon: Sun },
		{ value: "dark", label: "Dark", icon: Moon },
		{ value: "system", label: "System", icon: Monitor },
	];

	for (const m of modes) {
		const btn = document.createElement("button");
		btn.className = "color-mode-btn";
		if (m.value === currentColorMode) btn.classList.add("active");
		btn.dataset.mode = m.value;
		btn.innerHTML = iconSvg(m.icon, 16) + `<span>${m.label}</span>`;
		btn.addEventListener("click", () => {
			modeOptions.querySelectorAll(".color-mode-btn").forEach((el) =>
				el.classList.toggle("active", (el as HTMLElement).dataset.mode === m.value),
			);
			state.colorMode = m.value;
			applyColorMode(m.value);
			rpc.request.setColorMode({ mode: m.value });
		});
		modeOptions.appendChild(btn);
	}

	modeSection.appendChild(modeOptions);
	container.appendChild(modeSection);
}
