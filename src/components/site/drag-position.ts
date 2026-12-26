export interface GlassPosition {
	left: number;
	top: number;
}

export function clampGlassPosition(
	left: number,
	top: number,
	surfaceWidth: number,
	surfaceHeight: number,
	canvasWidth: number,
	canvasHeight: number,
): GlassPosition {
	return {
		left: Math.max(0, Math.min(left, Math.max(0, canvasWidth - surfaceWidth))),
		top: Math.max(0, Math.min(top, Math.max(0, canvasHeight - surfaceHeight))),
	};
}
