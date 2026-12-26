import { describe, expect, it } from "vitest";

import {
	liquidGlassElementName,
	observedLiquidGlassAttributes,
} from "../define-element.js";

describe("liquid glass custom element contract", () => {
	it("uses the expected custom element name and observes current public attributes", () => {
		expect(liquidGlassElementName).toBe("liquid-glass-surface");
		expect(observedLiquidGlassAttributes).not.toContain("scale");
		expect(observedLiquidGlassAttributes).not.toContain("active-edges");
		expect(observedLiquidGlassAttributes).not.toContain("deformation-x");
		expect(observedLiquidGlassAttributes).not.toContain("deformation-y");
	});
});
