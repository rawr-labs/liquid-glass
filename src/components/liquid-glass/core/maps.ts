import { blurField, encodeMaps, resolveDisplacementScale } from "./map-raster.js";
import { createLiquidGlassEdgeMaps } from "./edge-maps.js";
import type {
	LiquidGlassInteriorLens,
	LiquidGlassMapOptions,
	LiquidGlassMaps,
	LiquidGlassRadius,
	LiquidGlassShape,
} from "./types.js";

interface FieldSample {
	distanceInside: number;
	normalX: number;
	normalY: number;
}

const maxCacheEntries = 48;
const mapCache = new Map<string, LiquidGlassMaps>();
const requestedScale = 26;
const deformation = 3;
const fisheyeStrength = 1 + (deformation / 10) * 3.2;

export const liquidGlassControlRange = {
	min: 0,
	max: 10,
	decimals: 1,
} as const;

export function normalizeLiquidGlassControl(
	value: number | undefined,
	fallback: number,
): number {
	const safeValue = Number.isFinite(value) ? value : fallback;
	const clampedValue = Math.max(
		liquidGlassControlRange.min,
		Math.min(safeValue ?? fallback, liquidGlassControlRange.max),
	);
	const precision = 10 ** liquidGlassControlRange.decimals;

	return Math.round(clampedValue * precision) / precision;
}

export function resolveMapGeometry(options: LiquidGlassMapOptions) {
	const width = Math.max(1, Math.round(options.width));
	const height = Math.max(1, Math.round(options.height));
	const dprBucket = getDprBucket(options.dpr);
	const shape = options.shape;
	const radius = resolveRadius(width, height, options.radius, shape);
	const bezel = resolveBezelPixels(width, height, normalizeLiquidGlassControl(options.bezel, 5));
	const fillRefraction = options.fillRefraction === true;
	const interiorLens = fillRefraction ? options.interiorLens ?? "linear" : "linear";
	const key = [width, height, dprBucket, shape, radius, bezel, fillRefraction, interiorLens].join(":");
	return { width, height, dprBucket, shape, radius, bezel, fillRefraction, interiorLens, key };
}

export function createLiquidGlassMaps(options: LiquidGlassMapOptions): LiquidGlassMaps {
	return getOrCreateMaps(resolveMapGeometry(options));
}

export function getOrCreateMaps(geometry: ReturnType<typeof resolveMapGeometry>): LiquidGlassMaps {
	const { width, height, dprBucket, shape, radius, bezel, key } = geometry;
	const cachedMaps = mapCache.get(key);

	if (cachedMaps) {
		return cachedMaps;
	}

	const { mapWidth, mapHeight } = resolveMapSize(width, height, dprBucket);
	const { displacementX, displacementY } = rasterizeDisplacement(geometry, mapWidth, mapHeight);
	const displacementScale = resolveDisplacementScale(
		displacementX,
		displacementY,
		80,
	);
	const maps: LiquidGlassMaps = {
		...encodeMaps(
			displacementX,
			displacementY,
			mapWidth,
			mapHeight,
			radius,
			bezel,
			dprBucket,
			displacementScale,
		),
		...createLiquidGlassEdgeMaps(width, height, radius, shape),
	};

	mapCache.set(key, maps);

	if (mapCache.size > maxCacheEntries) {
		const firstKey = mapCache.keys().next().value;

		if (firstKey) {
			mapCache.delete(firstKey);
		}
	}

	return maps;
}

function rasterizeDisplacement(geometry: ReturnType<typeof resolveMapGeometry>, mapWidth: number, mapHeight: number) {
	const { width, height, radius, shape, bezel, fillRefraction, interiorLens } = geometry;
	const texel = Math.max(width / mapWidth, height / mapHeight);
	const startAtEdge = fillRefraction && bezel === 0;
	const boundary = new Float64Array(mapWidth * mapHeight);
	const displacementX = new Float32Array(mapWidth * mapHeight);
	const displacementY = new Float32Array(mapWidth * mapHeight);
	// Filled lenses are symmetric around both axes. Sample the bezel-only field
	// directly to preserve the normal chosen where two rectangle edges tie.
	const sampleWidth = fillRefraction ? Math.ceil(mapWidth / 2) : mapWidth;
	const sampleHeight = fillRefraction ? Math.ceil(mapHeight / 2) : mapHeight;

	for (let y = 0; y < sampleHeight; y += 1) {
		const cssY = ((y + 0.5) / mapHeight) * height;
		for (let x = 0; x < sampleWidth; x += 1) {
			const cssX = ((x + 0.5) / mapWidth) * width;
			const sample =
				shape === "circle"
					? sampleCircleField(cssX, cssY, width, height)
					: sampleRoundedRectField(cssX, cssY, width, height, radius);
			const index = y * mapWidth + x;

			if (sample.distanceInside < 0) {
				continue;
			}

			// Restore a neutral clip edge after smoothing without sampling the shape twice.
			boundary[index] = startAtEdge ? 1 : smootherstep(texel / 2, texel * 1.5, sample.distanceInside);

			if (fillRefraction) {
				const lens = filledLensOffset(
					cssX,
					cssY,
					width,
					height,
					sample.distanceInside,
					bezel,
					interiorLens,
				);
				displacementX[index] = lens.x;
				displacementY[index] = lens.y;
			} else if (bezel > 0 && sample.distanceInside <= bezel) {
				const edgeProgress = sample.distanceInside / bezel;
				const magnitude = bevelMagnitude(edgeProgress);

				displacementX[index] = -sample.normalX * magnitude * (requestedScale / 2);
				displacementY[index] = -sample.normalY * magnitude * (requestedScale / 2);
			}
			if (!fillRefraction) continue;
			const right = y * mapWidth + mapWidth - 1 - x;
			const bottom = (mapHeight - 1 - y) * mapWidth + x;
			const opposite = mapWidth * mapHeight - 1 - index;
			boundary[right] = boundary[index];
			boundary[bottom] = boundary[index];
			boundary[opposite] = boundary[index];
			const dx = displacementX[index];
			const dy = displacementY[index];
			displacementX[right] = -dx;
			displacementX[opposite] = -dx;
			displacementX[bottom] = dx;
			displacementY[bottom] = -dy;
			displacementY[opposite] = -dy;
			displacementY[right] = dy;
		}
	}

	const scratch = new Float64Array(mapWidth * mapHeight);
	blurField(displacementX, mapWidth, mapHeight, scratch, boundary);
	blurField(displacementY, mapWidth, mapHeight, scratch, boundary);
	return { displacementX, displacementY };
}

export function getDprBucket(dpr: number): number {
	if (dpr >= 2) {
		return 2;
	}

	if (dpr >= 1.5) {
		return 1.5;
	}

	return 1;
}

function resolveMapSize(
	width: number,
	height: number,
	dprBucket: number,
): { mapWidth: number; mapHeight: number } {
	const scale = Math.min(dprBucket, 1536 / Math.max(width, height), Math.sqrt(140_000 / (width * height)));
	return {
		mapWidth: Math.max(1, Math.floor(width * scale)),
		mapHeight: Math.max(1, Math.floor(height * scale)),
	};
}

export function resolveRadius(
	width: number,
	height: number,
	radius: LiquidGlassRadius,
	shape: LiquidGlassShape,
): number {
	const maxRadius = Math.min(width, height) / 2;

	if (shape === "circle" || radius === "capsule") {
		return maxRadius;
	}

	return maxRadius * (normalizeLiquidGlassControl(radius, 10) / 10);
}

function resolveBezelPixels(
	width: number,
	height: number,
	bezelControl: number,
): number {
	if (bezelControl === 0) return 0;
	const minDimension = Math.min(width, height);
	const maxBezel = Math.min(minDimension / 2, Math.max(2, minDimension * 0.38));

	return 1 + (maxBezel - 1) * (bezelControl / 10);
}

function sampleCircleField(
	x: number,
	y: number,
	width: number,
	height: number,
): FieldSample {
	const radius = Math.min(width, height) / 2;
	const dx = x - width / 2;
	const dy = y - height / 2;
	const distanceFromCenter = Math.hypot(dx, dy);
	const safeDistance = distanceFromCenter || 1;

	return {
		distanceInside: radius - distanceFromCenter,
		normalX: dx / safeDistance,
		normalY: dy / safeDistance,
	};
}

function sampleRoundedRectField(
	x: number,
	y: number,
	width: number,
	height: number,
	radius: number,
): FieldSample {
	const dx = x - width / 2;
	const dy = y - height / 2;
	const signX = dx < 0 ? -1 : 1;
	const signY = dy < 0 ? -1 : 1;
	const qx = Math.abs(dx) - (width / 2 - radius);
	const qy = Math.abs(dy) - (height / 2 - radius);
	const outsideX = Math.max(qx, 0);
	const outsideY = Math.max(qy, 0);
	const outsideDistance = outsideX && outsideY ? Math.hypot(outsideX, outsideY) : outsideX + outsideY;
	const insideDistance = Math.min(Math.max(qx, qy), 0);
	const signedDistance = outsideDistance + insideDistance - radius;
	const normal = roundedRectNormal(qx, qy, signX, signY, outsideDistance);

	return {
		distanceInside: -signedDistance,
		normalX: normal.x,
		normalY: normal.y,
	};
}

function roundedRectNormal(
	qx: number,
	qy: number,
	signX: number,
	signY: number,
	outsideDistance: number,
): { x: number; y: number } {
	if (qx > 0 && qy > 0) {
		const length = outsideDistance || 1;

		return {
			x: (signX * qx) / length,
			y: (signY * qy) / length,
		};
	}

	if (qx > qy) {
		return { x: signX, y: 0 };
	}

	return { x: 0, y: signY };
}

function bevelMagnitude(progress: number): number {
	const t = Math.max(0, Math.min(progress, 1));

	const squircleArc = 1 - Math.abs(2 * t - 1) ** 4;
	const curvedBezel =
		smootherstep(0, 0.12, t) *
		squircleArc *
		(1 - smootherstep(0.82, 1, t)) *
		0.9;

	return Math.min(1, curvedBezel);
}

function filledLensOffset(
	x: number,
	y: number,
	width: number,
	height: number,
	distanceInside: number,
	bezel: number,
	interiorLens: LiquidGlassInteriorLens,
): { x: number; y: number } {
	const centeredX = (x - width / 2) / Math.max(width / 2, 1);
	const centeredY = (y - height / 2) / Math.max(height / 2, 1);
	const radialDistance = Math.hypot(centeredX, centeredY);
	// Keep the edge ramp wider than twice the largest axis offset. A narrower
	// transition makes high-contrast backdrop edges jump at the clip boundary.
	const maximumAxisOffset = requestedScale * 0.36;
	const edgeRelease = bezel === 0
		? 1
		: smootherstep(0, Math.max(bezel, maximumAxisOffset * 2), distanceInside);
	const centerRelax = 1 - 0.1 * smootherstep(0.88, 1, Math.min(radialDistance, 1));
	const strength = edgeRelease * centerRelax;
	const interiorBlend =
		interiorLens === "fisheye"
			? (bezel === 0 ? 1 : smootherstep(bezel, Math.max(bezel * 2.4, bezel + 1), distanceInside))
			: 0;
	const lensX = fisheyeAxis(centeredX, interiorBlend);
	const lensY = fisheyeAxis(centeredY, interiorBlend);

	const offsetX = -lensX * requestedScale * 0.34 * strength;
	const offsetY = -lensY * requestedScale * 0.36 * strength;
	return {
		// An immediate edge can have full strength even on tiny surfaces. Stop
		// sampling at the center so it cannot overshoot through the opposite edge.
		x: bezel === 0 ? containAxisOffset(offsetX, width / 2 - x) : offsetX,
		y: bezel === 0 ? containAxisOffset(offsetY, height / 2 - y) : offsetY,
	};
}

function containAxisOffset(offset: number, distanceToCenter: number): number {
	return clampNumber(offset, Math.min(0, distanceToCenter), Math.max(0, distanceToCenter));
}

function fisheyeAxis(value: number, blend: number): number {
	if (blend <= 0) {
		return value;
	}

	const sign = value < 0 ? -1 : 1;
	const absoluteValue = Math.abs(value);
	const curveGain = 1 + (fisheyeStrength - 1) * absoluteValue * absoluteValue;
	const curvedValue = sign * absoluteValue * curveGain;
	const clampedValue = clampNumber(curvedValue, -1.8, 1.8);

	return value + (clampedValue - value) * blend;
}

function smootherstep(edge0: number, edge1: number, value: number): number {
	if (edge0 === edge1) {
		return value < edge0 ? 0 : 1;
	}

	const x = Math.max(0, Math.min((value - edge0) / (edge1 - edge0), 1));

	return x * x * x * (x * (x * 6 - 15) + 10);
}

function clampNumber(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(value, max));
}
