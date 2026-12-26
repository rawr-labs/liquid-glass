import { expect, it } from "vitest";
import { clampGlassPosition } from "../drag-position.js";

it("keeps a glass surface inside the canvas at both edges", () => {
	expect(clampGlassPosition(-12, 900, 100, 80, 500, 400)).toEqual({
		left: 0,
		top: 320,
	});
});

it("anchors an oversized surface at the canvas origin", () => {
	expect(clampGlassPosition(40, 25, 600, 500, 500, 400)).toEqual({
		left: 0,
		top: 0,
	});
});
