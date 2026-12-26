import { describe, expect, it } from "vitest";

import {
	liquidGlassPropsToAttributes,
} from "../attributes.js";

describe("liquid glass attributes", () => {
	it("maps camelCase props to kebab-case custom element attributes", () => {
		expect(
			liquidGlassPropsToAttributes({
				id: "nav-glass",
				radius: "capsule",
				bezel: 1,
				fillRefraction: true,
				interiorLens: "fisheye",
				frosted: 4,
				frostedTint: "black",
			}),
		).toEqual({
			id: "nav-glass",
			radius: "capsule",
			bezel: "1",
			"fill-refraction": "true",
			"interior-lens": "fisheye",
			frosted: "4",
			"frosted-tint": "black",
		});
	});
});
