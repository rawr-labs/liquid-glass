import type { LiquidGlassMaps } from "./types.js";

const neutralChannel = 128;

export function blurField(
	field: Float32Array,
	width: number,
	height: number,
	scratch: Float64Array,
	boundary: Float64Array,
): void {
	// The 3×3 kernel separates into two [1, 2, 1] passes. Retain horizontal
	// precision and the original Float32 rounding before applying the clip.
	for (let y = 0; y < height; y += 1) {
		const row = y * width;
		for (let x = 0; x < width; x += 1) {
			const left = row + Math.max(0, x - 1);
			const right = row + Math.min(width - 1, x + 1);
			scratch[row + x] = field[left] + 2 * field[row + x] + field[right];
		}
	}
	for (let y = 0; y < height; y += 1) {
		const top = Math.max(0, y - 1) * width;
		const row = y * width;
		const bottom = Math.min(height - 1, y + 1) * width;
		for (let x = 0; x < width; x += 1) {
			const smoothed = (scratch[top + x] + 2 * scratch[row + x] + scratch[bottom + x]) / 16;
			field[row + x] = Math.fround(smoothed) * boundary[row + x];
		}
	}
}

export function resolveDisplacementScale(
	displacementX: Float32Array,
	displacementY: Float32Array,
	maxScale: number,
): number {
	let maxOffset = 0;

	for (let index = 0; index < displacementX.length; index += 1) {
		maxOffset = Math.max(
			maxOffset,
			Math.abs(displacementX[index]),
			Math.abs(displacementY[index]),
		);
	}

	return Math.max(20, Math.min(Math.ceil(maxOffset * 2), maxScale));
}

export function encodeMaps(
	displacementX: Float32Array,
	displacementY: Float32Array,
	width: number,
	height: number,
	radius: number,
	bezel: number,
	dprBucket: number,
	displacementScale: number,
): Omit<LiquidGlassMaps, "rimMask" | "outlineMask"> {
	const canvas = document.createElement("canvas");

	canvas.width = width;
	canvas.height = height;

	const context = canvas.getContext("2d");

	if (!context) {
		throw new Error("Could not create liquid glass canvas context.");
	}

	const displacementData = context.createImageData(width, height);

	for (let index = 0; index < displacementX.length; index += 1) {
		const pixelIndex = index * 4;

		displacementData.data[pixelIndex] = encodeChannel(
			displacementX[index],
			displacementScale,
		);
		displacementData.data[pixelIndex + 1] = encodeChannel(
			displacementY[index],
			displacementScale,
		);
		displacementData.data[pixelIndex + 2] = neutralChannel;
		displacementData.data[pixelIndex + 3] = 255;
	}

	context.putImageData(displacementData, 0, 0);

	const displacementMap = canvas.toDataURL("image/png");

	return {
		displacementMap,
		mapWidth: width,
		mapHeight: height,
		radius,
		bezel,
		dprBucket,
		displacementScale,
	};
}

function encodeChannel(value: number, displacementScale: number): number {
	return Math.max(
		0,
		Math.min(255, Math.round(255 * (0.5 + value / displacementScale))),
	);
}
