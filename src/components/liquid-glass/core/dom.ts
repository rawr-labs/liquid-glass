import { getOrCreateMaps, normalizeLiquidGlassControl, resolveMapGeometry, resolveRadius } from "./maps.js";
import type { LiquidGlassMapOptions, LiquidGlassInteriorLens, LiquidGlassRadius, LiquidGlassShape } from "./types.js";

interface LiquidGlassSurfaceElements {
	surface: HTMLElement;
	host: HTMLElement;
	filter: Element;
	feImage: SVGFEImageElement;
	rimImage: SVGFEImageElement;
	outlineImage: SVGFEImageElement;
	frostedBlur: SVGFEGaussianBlurElement | null;
	displacement: SVGFEDisplacementMapElement;
}

export interface LiquidGlassSurfaceController {
	update: (geometryChanged?: boolean) => void;
	destroy: () => void;
}

export function mountLiquidGlassSurface(surface: HTMLElement, host = surface): LiquidGlassSurfaceController | null {
	const filter = document.getElementById(surface.dataset.liquidGlassFilterId ?? "");
	const feImage = filter?.querySelector<SVGFEImageElement>("[data-liquid-glass-displacement-image]");
	const rimImage = filter?.querySelector<SVGFEImageElement>("[data-liquid-glass-rim-image]");
	const outlineImage = filter?.querySelector<SVGFEImageElement>("[data-liquid-glass-outline-image]");
	const frostedBlur = filter?.querySelector<SVGFEGaussianBlurElement>("[data-liquid-glass-frosted-blur]") ?? null;
	const displacement = filter?.querySelector<SVGFEDisplacementMapElement>("[data-liquid-glass-displacement-map]");
	if (!filter || filter.localName !== "filter" || !feImage || !rimImage || !outlineImage || !displacement) {
		setFallback(surface, "missing-filter", host);
		reportError(surface, new Error("Liquid Glass filter elements are missing. Mount the complete SVG filter and surface together."));
		return null;
	}
	const elements = { surface, host, filter, feImage, rimImage, outlineImage, frostedBlur, displacement };
	let appliedGeometry: string | undefined;
	let previousFrosted: number | undefined;
	let previousTint: string | undefined;
	let frame: number | undefined;
	let destroyed = false;
	const update = (geometryChanged = true) => {
		if (destroyed) return;
		const frosted = readFrosted(surface);
		const tint = surface.dataset.liquidGlassFrostedTint;
		if (frosted !== previousFrosted || tint !== previousTint) {
			applyFrostedStyles(surface, frosted);
		}
		const nextGeometry = geometryChanged || appliedGeometry === undefined
			? updateGeometry(elements, appliedGeometry)
			: appliedGeometry;
		if (nextGeometry !== undefined && (appliedGeometry === undefined || frosted !== previousFrosted)) {
			applyBackdrop(elements, frosted);
		}
		appliedGeometry = nextGeometry;
		previousFrosted = frosted;
		previousTint = tint;
	};
	const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
		if (destroyed || frame !== undefined) return;
		frame = requestAnimationFrame(() => {
			frame = undefined;
			update();
		});
	});
	observer?.observe(surface);
	update();
	return {
		update,
		destroy() {
			destroyed = true;
			observer?.disconnect();
			if (frame !== undefined) cancelAnimationFrame(frame);
		},
	};
}

function updateGeometry(elements: LiquidGlassSurfaceElements, appliedGeometry?: string): string | undefined {
	const { surface, host } = elements;
	const rect = surface.getBoundingClientRect();
	const options = readSurfaceOptions(surface, rect.width, rect.height);
	const radius = resolveRadius(rect.width, rect.height, options.radius, options.shape);
	// Keep the inscribed clip accurate even when a fractional resize reuses the raster.
	const clip = options.shape === "circle" ? `circle(${radius}px at 50% 50%)` : "";
	surface.style.clipPath = clip;
	host.style.clipPath = clip;
	const fallback = rect.width < 1 || rect.height < 1 ? "zero-size"
		: !supportsSvgBackdropFilter() ? "unsupported-browser" : undefined;
	if (fallback) {
		setRadius(elements, radius);
		setFallback(surface, fallback, host);
		return;
	}
	const geometry = resolveMapGeometry(options);
	if (geometry.key === appliedGeometry) {
		return appliedGeometry;
	}
	try {
		const maps = getOrCreateMaps(geometry);
		const width = String(geometry.width);
		const height = String(geometry.height);
		elements.filter.setAttribute("width", width);
		elements.filter.setAttribute("height", height);
		for (const [image, href] of [
			[elements.feImage, maps.displacementMap],
			[elements.rimImage, maps.rimMask],
			[elements.outlineImage, maps.outlineMask],
		] as const) {
			image.setAttribute("href", href);
			image.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", href);
			image.setAttribute("width", width);
			image.setAttribute("height", height);
		}
		elements.displacement.setAttribute("scale", String(maps.displacementScale));
		setRadius(elements, maps.radius);
		// Ready means the map and filter are installed, not a pixel-level rendering probe.
		surface.dataset.liquidGlassReady = "true";
		delete surface.dataset.liquidGlassFallback;
		delete surface.dataset.liquidGlassFallbackReason;
		return geometry.key;
	} catch (cause) {
		setRadius(elements, radius);
		setFallback(surface, "generation-failed", host);
		reportError(surface, new Error("Liquid Glass map generation failed. Check canvas availability and the surface dimensions, then retry update().", { cause }));
	}
}

function setRadius({ surface, host }: LiquidGlassSurfaceElements, radius: number): void {
	surface.style.setProperty("--liquid-glass-radius", `${radius}px`);
	host.style.setProperty("--liquid-glass-radius", `${radius}px`);
}

function applyFrostedStyles(surface: HTMLElement, frosted: number): void {
	surface.style.setProperty("--liquid-glass-frosted-tint", surface.dataset.liquidGlassFrostedTint === "black" ? "0 0 0" : "255 255 255");
	surface.style.setProperty("--liquid-glass-frosted-alpha", String(0.05 + frosted * 0.035));
	surface.style.setProperty("--liquid-glass-frosted-blur", `${resolveFrostedBlur(frosted)}px`);
	surface.style.setProperty("--liquid-glass-frosted-saturate", String(Math.max(0.86, 1.12 - frosted * 0.026)));
}

function applyBackdrop(elements: LiquidGlassSurfaceElements, frosted: number): void {
	const { host, filter, frostedBlur } = elements;
	const blur = resolveFrostedBlur(frosted);
	const value = [
		`url("#${filter.id}")`,
		...(frostedBlur ? [] : [`blur(${formatCssNumber(blur)}px)`]),
		`contrast(${formatCssNumber(1.18 - frosted * 0.018)})`,
		`brightness(${formatCssNumber(1.08 - frosted * 0.006)})`,
		`saturate(${formatCssNumber(Math.max(0.86, 1.12 - frosted * 0.026))})`,
	].join(" ");
	// Blur the backdrop before displacement so Frosted does not wash out the
	// refraction at the clip edge. Older manually-authored filters can omit the
	// node and retain the CSS fallback behavior.
	frostedBlur?.setAttribute("stdDeviation", formatCssNumber(blur));
	// Keep the fixed backdrop layer live while the page scrolls. Chromium can otherwise
	// delay repainting a URL-backed backdrop filter until the next scroll step.
	host.style.setProperty("will-change", "backdrop-filter");
	host.style.setProperty("backdrop-filter", value);
	host.style.setProperty("-webkit-backdrop-filter", value);
}

function setFallback(surface: HTMLElement, reason: string, host = surface): void {
	host.style.removeProperty("will-change");
	host.style.removeProperty("backdrop-filter");
	host.style.removeProperty("-webkit-backdrop-filter");
	delete surface.dataset.liquidGlassReady;
	delete surface.dataset.liquidGlassSvgBackdrop;
	surface.dataset.liquidGlassFallback = "true";
	surface.dataset.liquidGlassFallbackReason = reason;
}

function reportError(surface: HTMLElement, error: Error): void {
	surface.dispatchEvent(new CustomEvent<Error>("liquid-glass-error", { detail: error, bubbles: true, composed: true }));
	console.error(error);
}

function readSurfaceOptions(
	surface: HTMLElement,
	width: number,
	height: number,
): LiquidGlassMapOptions {
	return {
		width,
		height,
		shape: readShape(surface),
		radius: readRadius(surface),
		bezel: readControl(surface.dataset.liquidGlassBezel, 5),
		dpr: window.devicePixelRatio || 1,
		fillRefraction: surface.dataset.liquidGlassFillRefraction === "true",
		interiorLens: readInteriorLens(surface),
	};
}

function readShape(surface: HTMLElement): LiquidGlassShape {
	return surface.dataset.liquidGlassShape === "circle" ? "circle" : "rounded-rect";
}

function readRadius(surface: HTMLElement): LiquidGlassRadius {
	const value = surface.dataset.liquidGlassRadius;

	if (!value || value === "capsule") {
		return "capsule";
	}

	const parsedRadius = readNumber(value, 10);

	if (!Number.isFinite(parsedRadius)) {
		return "capsule";
	}

	return normalizeLiquidGlassControl(parsedRadius, 10);
}

function readFrosted(surface: HTMLElement): number {
	return readControl(surface.dataset.liquidGlassFrosted, 0);
}

function resolveFrostedBlur(frosted: number): number {
	return 0.25 + frosted * 0.75;
}

function readInteriorLens(surface: HTMLElement): LiquidGlassInteriorLens {
	const lens = surface.dataset.liquidGlassInteriorLens;

	if (lens === "fisheye") {
		return lens;
	}

	return "linear";
}

function readControl(value: string | undefined, fallback: number): number {
	return normalizeLiquidGlassControl(readNumber(value, fallback), fallback);
}

function readNumber(value: string | undefined, fallback: number): number {
	if (!value) {
		return fallback;
	}

	const parsedValue = Number(value);

	return Number.isFinite(parsedValue) ? parsedValue : fallback;
}

function formatCssNumber(value: number): string {
	return String(Math.round(value * 1000) / 1000);
}

function supportsSvgBackdropFilter(): boolean {
	// CSS.supports only checks syntax. Restrict URL refraction to Chromium;
	// other engines use the explicit CSS blur/tint fallback until verified.
	const chromium = /(?:Chrome|Chromium)\/\d+/.test(navigator.userAgent);
	return chromium && typeof CSS !== "undefined" && typeof CSS.supports === "function"
		&& CSS.supports("backdrop-filter", 'url("#liquid-glass-filter")');
}
