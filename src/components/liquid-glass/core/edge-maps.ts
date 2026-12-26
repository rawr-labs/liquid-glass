import type { LiquidGlassMaps, LiquidGlassShape } from "./types.js";

const edgeWidth = 0.5;

// Vector strokes keep the hairlines smooth independently of the capped
// displacement raster. Both strokes sit inside the same shape clip.
export function createLiquidGlassEdgeMaps(
	width: number,
	height: number,
	radius: number,
	shape: LiquidGlassShape,
): Pick<LiquidGlassMaps, "rimMask" | "outlineMask"> {
	const outline = edgeGeometry(width, height, radius, shape, edgeWidth / 2);
	const rim = edgeGeometry(width, height, radius, shape, edgeWidth * 1.5);
	const top = shape === "circle" ? height / 2 - radius : 0;
	const bottom = height - top;
	const lightWidth = width * 0.22;
	const lightHeight = Math.min(width, height) * 0.24;
	const gradients = [top, bottom].map((y, index) => `
		<radialGradient id="light-${index}" gradientUnits="userSpaceOnUse"
			cx="0" cy="0" r="1" gradientTransform="translate(${width / 2} ${y}) scale(${lightWidth} ${lightHeight})">
			<stop offset="0" stop-color="white" stop-opacity="1"/>
			<stop offset="0.5" stop-color="white" stop-opacity="0.55"/>
			<stop offset="1" stop-color="white" stop-opacity="0"/>
		</radialGradient>`).join("");

	return {
		outlineMask: svgImage(width, height,
			`<g fill="none" stroke="rgb(64,68,72)" stroke-width="${edgeWidth}" opacity="0.35">${outline}</g>`),
		rimMask: svgImage(width, height, `<defs>${gradients}</defs>
			<g fill="none" stroke-width="${edgeWidth}">
				<g stroke="white" opacity="0.14">${rim}</g>
				<g stroke="url(#light-0)" opacity="0.3">${rim}</g>
				<g stroke="url(#light-1)" opacity="0.3">${rim}</g>
			</g>`),
	};
}

function edgeGeometry(
	width: number,
	height: number,
	radius: number,
	shape: LiquidGlassShape,
	requestedInset: number,
): string {
	const inset = Math.min(requestedInset, Math.min(width, height) / 2);
	const innerRadius = Math.max(0, radius - inset);
	if (shape === "circle") {
		return `<circle cx="${width / 2}" cy="${height / 2}" r="${innerRadius}"/>`;
	}
	return `<rect x="${inset}" y="${inset}" width="${width - inset * 2}"
		height="${height - inset * 2}" rx="${innerRadius}"/>`;
}

function svgImage(width: number, height: number, content: string): string {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"
		viewBox="0 0 ${width} ${height}" shape-rendering="geometricPrecision">${content}</svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
