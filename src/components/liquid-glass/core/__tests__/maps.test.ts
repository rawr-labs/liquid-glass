import { describe, expect, it } from "vitest";

import {
	createLiquidGlassMaps,
	getDprBucket,
	normalizeLiquidGlassControl,
} from "../maps.js";
import type { LiquidGlassMapOptions } from "../types.js";

interface CapturedImageData {
	width: number;
	height: number;
	data: Uint8ClampedArray;
}

describe("liquid glass map controls", () => {
	it("normalizes controls to the 0-10 range with one decimal place", () => {
		expect(normalizeLiquidGlassControl(-1, 4)).toBe(0);
		expect(normalizeLiquidGlassControl(4.46, 4)).toBe(4.5);
		expect(normalizeLiquidGlassControl(10.49, 4)).toBe(10);
		expect(normalizeLiquidGlassControl(Number.NaN, 1.5)).toBe(1.5);
	});

	it("buckets DPR for map cache and generation limits", () => {
		expect(getDprBucket(1)).toBe(1);
		expect(getDprBucket(1.6)).toBe(1.5);
		expect(getDprBucket(2.25)).toBe(2);
	});

	it.each([true, false])("samples inward with fillRefraction=%s", (fillRefraction) => {
		const { image } = captureDisplacementMap({
			width: 118, height: 54, shape: "rounded-rect", radius: "capsule",
			bezel: 5, dpr: 1, fillRefraction,
		});
		expect(channelAt(image, 10, 27, 0)).toBeGreaterThan(128);
		expect(channelAt(image, 107, 27, 0)).toBeLessThan(128);
		expect(channelAt(image, 59, 7, 1)).toBeGreaterThan(128);
		expect(channelAt(image, 59, 46, 1)).toBeLessThan(128);
	});

	it.each([true, false])("keeps the clip boundary neutral after smoothing with fillRefraction=%s", (fillRefraction) => {
		const { image } = captureDisplacementMap({
			width: 120, height: 60, shape: "rounded-rect", radius: 0,
			bezel: 5, dpr: 1, fillRefraction,
		});
		for (let x = 0; x < image.width; x += 1) {
			expect(channelAt(image, x, 0, 1)).toBe(128);
			expect(channelAt(image, x, image.height - 1, 1)).toBe(128);
		}
		for (let y = 0; y < image.height; y += 1) {
			expect(channelAt(image, 0, y, 0)).toBe(128);
			expect(channelAt(image, image.width - 1, y, 0)).toBe(128);
		}
	});

	it("brings background into a filled lens without a sharp top or bottom jump", () => {
		const { image, maps } = captureDisplacementMap({
			width: 120, height: 60, shape: "rounded-rect", radius: 0,
			bezel: 0.5, dpr: 1,
			fillRefraction: true, interiorLens: "fisheye",
		});
		for (const y of [0, 1, 2, 56, 57, 58]) {
			const first = y + (channelAt(image, 60, y, 1) / 255 - 0.5) * maps.displacementScale;
			const next = y + 1 + (channelAt(image, 60, y + 1, 1) / 255 - 0.5) * maps.displacementScale;
			expect(Math.abs(next - first)).toBeLessThan(2);
		}
	});

	it.each([
		["rounded-rect", "linear", 1], ["rounded-rect", "fisheye", 2],
		["circle", "linear", 2], ["circle", "fisheye", 1],
	] as const)("starts zero-bezel %s %s refraction at the first inside texel at DPR %s", (shape, interiorLens, dpr) => {
		const { image, maps } = captureDisplacementMap({
			width: 124, height: 62, shape, radius: 0,
			bezel: 0, dpr,
			fillRefraction: true, interiorLens,
		});
		const x = Math.floor(image.width / 2);
		const topOffset = (channelAt(image, x, 0, 1) / 255 - 0.5) * maps.displacementScale;
		const bottomOffset = (channelAt(image, x, image.height - 1, 1) / 255 - 0.5) * maps.displacementScale;
		expect(topOffset).toBeGreaterThan(3);
		expect(bottomOffset).toBeLessThan(-3);
		const y = Math.floor(image.height / 2);
		const left = shape === "circle" ? Math.floor((image.width - image.height) / 2) : 0;
		const right = image.width - left - 1;
		const leftOffset = (channelAt(image, left, y, 0) / 255 - 0.5) * maps.displacementScale;
		const rightOffset = (channelAt(image, right, y, 0) / 255 - 0.5) * maps.displacementScale;
		expect(leftOffset).toBeGreaterThan(3);
		expect(rightOffset).toBeLessThan(-3);
		if (shape === "circle") {
			expect(channelAt(image, 0, 0, 0)).toBe(128);
			expect(channelAt(image, 0, 0, 1)).toBe(128);
		}
	});

	it.each([[1200, 300], [300, 1200], [8, 1000], [1000, 8]])("bounds raster work and preserves aspect ratio for %s x %s", (width, height) => {
		const { maps } = captureDisplacementMap({
			width, height, shape: "rounded-rect", radius: 2,
			bezel: 3, dpr: 2,
		});
		expect(maps.mapWidth * maps.mapHeight).toBeLessThanOrEqual(140_000);
		expect(Math.max(maps.mapWidth, maps.mapHeight)).toBeLessThanOrEqual(1536);
		expect(Math.abs(maps.mapWidth / width - maps.mapHeight / height)).toBeLessThanOrEqual(1 / Math.min(width, height));
	});

	it.each([
		[448, 256, 0, 0],
		[448, 256, 1.2, 15.36],
		[256, 448, 1.2, 15.36],
		[448, 256, 10, 128],
	] as const)("resolves %s x %s radius %s from the shortest side", (width, height, radius, expected) => {
		const { maps } = captureDisplacementMap({
			width, height, radius, shape: "rounded-rect", bezel: 1,
			dpr: 1, fillRefraction: true,
		});
		expect(maps.radius).toBeCloseTo(expected);
	});

	it.each([["rounded-rect", 1600], ["circle", 240]] as const)("keeps half-pixel %s edges inside the clip independently of raster resolution", (shape, width) => {
		const { maps } = captureDisplacementMap({
			width, height: 120, shape, radius: 10,
			bezel: 0.5, dpr: 1,
		});
		for (const [source, inset] of [[maps.outlineMask, 0], [maps.rimMask, 0.5]] as const) {
			const svg = new DOMParser().parseFromString(decodeURIComponent(source.slice(source.indexOf(",") + 1)), "image/svg+xml");
			const edge = svg.querySelector("circle, rect");
			if (!edge) throw new Error("Expected vector edge geometry.");
			const strokeWidth = Number(edge.closest("[stroke-width]")?.getAttribute("stroke-width"));
			expect(strokeWidth).toBe(0.5);
			const outerTop = shape === "circle"
				? Number(edge.getAttribute("cy")) - Number(edge.getAttribute("r")) - strokeWidth / 2
				: Number(edge.getAttribute("y")) - strokeWidth / 2;
			const outerLeft = shape === "circle"
				? Number(edge.getAttribute("cx")) - Number(edge.getAttribute("r")) - strokeWidth / 2
				: Number(edge.getAttribute("x")) - strokeWidth / 2;
			expect(outerTop).toBe(inset);
			expect(outerLeft).toBe((shape === "circle" ? width / 2 - 60 : 0) + inset);
		}
	});

	it("holds filled refraction at the former scale-1 strength", () => {
		const { image, maps } = captureDisplacementMap({
			width: 120, height: 60, shape: "rounded-rect", radius: 0,
			bezel: 0.5, dpr: 1, fillRefraction: true,
		});
		const xOffset = (channelAt(image, 90, 30, 0) / 255 - 0.5) * maps.displacementScale;
		expect(xOffset).toBeGreaterThan(-4.8);
		expect(xOffset).toBeLessThan(-4);
	});

});

function captureDisplacementMap(options: LiquidGlassMapOptions) {
	const captures: CapturedImageData[] = [];
	const originalGetContext = HTMLCanvasElement.prototype.getContext;
	const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;

	HTMLCanvasElement.prototype.getContext = function getContext(contextId: string) {
		if (contextId !== "2d") {
			return null;
		}

		return {
			createImageData: (width: number, height: number) =>
				({
					width,
					height,
					data: new Uint8ClampedArray(width * height * 4),
					colorSpace: "srgb",
				}) as ImageData,
			putImageData: (imageData: ImageData) => {
				captures.push({
					width: imageData.width,
					height: imageData.height,
					data: new Uint8ClampedArray(imageData.data),
				});
			},
		} as unknown as CanvasRenderingContext2D;
	} as typeof HTMLCanvasElement.prototype.getContext;

	HTMLCanvasElement.prototype.toDataURL = function toDataURL() {
		return `data:image/png;base64,test-${captures.length}`;
	};

	try {
		const maps = createLiquidGlassMaps(options);
		const image = captures[0];
		if (!image) throw new Error("Expected displacement image data.");
		return { image, maps };
	} finally {
		HTMLCanvasElement.prototype.getContext = originalGetContext;
		HTMLCanvasElement.prototype.toDataURL = originalToDataURL;
	}

}

function channelAt(image: CapturedImageData, x: number, y: number, channel: number): number {
	return image.data[(y * image.width + x) * 4 + channel] ?? 0;
}
