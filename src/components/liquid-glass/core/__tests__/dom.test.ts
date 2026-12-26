import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountLiquidGlassSurface } from "../dom.js";
import { defineLiquidGlassElement } from "../define-element.js";
import { getOrCreateMaps } from "../maps.js";

vi.mock("../maps.js", async (importOriginal) => {
	const original = await importOriginal<typeof import("../maps.js")>();
	return { ...original, getOrCreateMaps: vi.fn() };
});

let notifyResize: () => void;
const disconnect = vi.fn();
const observe = vi.fn();
const generatedMap = {
	displacementMap: "data:image/png;base64,test",
	rimMask: "data:image/png;base64,rim",
	outlineMask: "data:image/png;base64,outline",
	mapWidth: 448,
	mapHeight: 256,
	radius: 15.36,
	bezel: 2,
	dprBucket: 1,
	displacementScale: 24,
};

beforeEach(() => {
	vi.mocked(getOrCreateMaps).mockReset().mockReturnValue(generatedMap);
	vi.stubGlobal("CSS", { supports: vi.fn(() => true) });
	vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Chrome/140.0.0.0");
	vi.stubGlobal("ResizeObserver", class {
		constructor(notify: () => void) { notifyResize = notify; }
		observe = observe;
		disconnect = disconnect;
	});
	vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 448, 256));
	observe.mockClear();
	disconnect.mockClear();
});

afterEach(() => {
	document.body.replaceChildren();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function mountFixture() {
	document.body.innerHTML = `<svg><filter id="card-filter">
		<feImage data-liquid-glass-displacement-image />
		<feImage data-liquid-glass-rim-image />
		<feImage data-liquid-glass-outline-image />
		<feDisplacementMap data-liquid-glass-displacement-map />
	</filter></svg><div data-liquid-glass-filter-id="card-filter" data-liquid-glass-radius="1.2"></div>`;
	const surface = document.querySelector("div");
	if (!surface) throw new Error("Missing test surface");
	const controller = mountLiquidGlassSurface(surface);
	if (!controller) throw new Error("Missing test controller");
	return { surface, controller };
}

describe("liquid glass rendering lifecycle", () => {
	it("uses the generated pixel radius, including after resize", () => {
		const { surface, controller } = mountFixture();
		expect(surface.style.getPropertyValue("--liquid-glass-radius")).toBe("15.36px");
		vi.mocked(surface.getBoundingClientRect).mockReturnValue(new DOMRect(0, 0, 448, 200));
		vi.mocked(getOrCreateMaps).mockReturnValueOnce({ ...generatedMap, radius: 12 });
		controller.update();
		expect(surface.style.getPropertyValue("--liquid-glass-radius")).toBe("12px");
		controller.destroy();
		expect(disconnect).toHaveBeenCalledOnce();
	});

	it("retains equivalent maps, installs the last resize of a frame, and cancels pending work on teardown", () => {
		vi.useFakeTimers();
		try {
			const { surface, controller } = mountFixture();
			const filter = document.querySelector("filter")!;
			const mutations = new MutationObserver(() => {});
			mutations.observe(filter, { attributes: true, subtree: true });
			surface.dataset.liquidGlassRadius = "1.21";
			notifyResize();
			vi.advanceTimersToNextFrame();
			expect(mutations.takeRecords()).toHaveLength(0);

			vi.mocked(surface.getBoundingClientRect).mockReturnValue(new DOMRect(0, 0, 320, 72));
			notifyResize();
			vi.mocked(surface.getBoundingClientRect).mockReturnValue(new DOMRect(0, 0, 640, 72));
			notifyResize();
			expect(filter.getAttribute("width")).toBe("448");
			vi.advanceTimersToNextFrame();
			expect(filter.getAttribute("width")).toBe("640");

			notifyResize();
			controller.destroy();
			vi.mocked(surface.getBoundingClientRect).mockReturnValue(new DOMRect());
			vi.advanceTimersToNextFrame();
			expect(surface.dataset.liquidGlassReady).toBe("true");
			mutations.disconnect();
		} finally {
			vi.useRealTimers();
		}
	});

	it("does not treat CSS syntax support in an unverified engine as working SVG refraction", () => {
		vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Version/18.0 Safari/605.1.15");
		const { surface } = mountFixture();
		expect(getOrCreateMaps).not.toHaveBeenCalled();
		expect(surface.dataset.liquidGlassFallbackReason).toBe("unsupported-browser");
		expect(surface.dataset.liquidGlassReady).toBeUndefined();
		expect(surface.style.getPropertyValue("--liquid-glass-radius")).toBe("15.36px");
	});

	it("clears stale filter state and reports a generation failure, then recovers", () => {
		const { surface, controller } = mountFixture();
		const errorListener = vi.fn();
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		surface.addEventListener("liquid-glass-error", errorListener);
		surface.dataset.liquidGlassBezel = "1";
		vi.mocked(getOrCreateMaps).mockImplementationOnce(() => { throw new Error("Canvas unavailable"); });
		controller.update();
		expect(surface.style.getPropertyValue("backdrop-filter")).toBe("");
		expect(surface.dataset.liquidGlassReady).toBeUndefined();
		expect(surface.dataset.liquidGlassSvgBackdrop).toBeUndefined();
		expect(surface.dataset.liquidGlassFallbackReason).toBe("generation-failed");
		expect(errorListener).toHaveBeenCalledOnce();
		expect(log).toHaveBeenCalledOnce();
		controller.update();
		expect(surface.dataset.liquidGlassReady).toBe("true");
		expect(surface.dataset.liquidGlassFallbackReason).toBeUndefined();
	});

	it("can initialize and update without ResizeObserver", () => {
		vi.stubGlobal("ResizeObserver", undefined);
		const { surface, controller } = mountFixture();
		expect(surface.dataset.liquidGlassReady).toBe("true");
		controller.update();
		controller.destroy();
	});

	it("uses an inscribed circular clip for a non-square circle", () => {
		const { surface, controller } = mountFixture();
		surface.dataset.liquidGlassShape = "circle";
		vi.mocked(getOrCreateMaps).mockReturnValueOnce({ ...generatedMap, radius: 128 });
		controller.update();
		expect(surface.style.clipPath).toBe("circle(128px at 50% 50%)");
	});

	it("preserves nodes and observer, batches geometry changes, and skips maps for tint or identical values", async () => {
		defineLiquidGlassElement();
		const host = document.createElement("liquid-glass-surface");
		const hostSetProperty = vi.spyOn(host.style, "setProperty");
		document.body.append(host);
		const surface = host.querySelector<HTMLElement>(".liquid-glass");
		const svg = host.querySelector("svg");
		vi.mocked(getOrCreateMaps).mockClear();
		host.setAttribute("radius", "2");
		host.setAttribute("bezel", "3");
		await Promise.resolve();
		expect(getOrCreateMaps).toHaveBeenCalledOnce();
		expect(hostSetProperty).toHaveBeenCalledWith("backdrop-filter", expect.stringMatching(/^url\("#liquid-glass-\d+-filter"\)/));
		expect(host.style.getPropertyValue("backdrop-filter")).not.toContain("blur(");
		expect(host.style.getPropertyValue("will-change")).toBe("backdrop-filter");
		expect(surface?.style.getPropertyValue("backdrop-filter")).toBe("");
		expect(svg?.querySelector("[data-liquid-glass-frosted-blur]")?.getAttribute("stdDeviation")).toBe("0.25");
		expect(svg?.querySelector("[data-liquid-glass-rim-image]")?.getAttribute("href")).toBe(generatedMap.rimMask);
		expect(svg?.querySelector("[data-liquid-glass-outline-image]")?.getAttribute("href")).toBe(generatedMap.outlineMask);
		vi.mocked(getOrCreateMaps).mockClear();
		host.setAttribute("radius", "2");
		host.setAttribute("frosted", "7");
		host.setAttribute("frosted-tint", "black");
		await Promise.resolve();
		expect(getOrCreateMaps).not.toHaveBeenCalled();
		expect(svg?.querySelector("[data-liquid-glass-frosted-blur]")?.getAttribute("stdDeviation")).toBe("5.5");
		expect(host.querySelector(".liquid-glass")).toBe(surface);
		expect(host.querySelector("svg")).toBe(svg);
		expect(observe).toHaveBeenCalledOnce();
		expect(disconnect).not.toHaveBeenCalled();
		expect(surface?.getAttribute("style")).toContain("--liquid-glass-frosted-tint: 0 0 0");
		host.remove();
		expect(disconnect).toHaveBeenCalledOnce();
		document.body.append(host);
		expect(host.querySelector("svg")).toBe(svg);
		expect(observe).toHaveBeenCalledTimes(2);
	});
});
