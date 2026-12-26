import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, expectTypeOf } from "vitest";

import { LiquidGlassSurface, type LiquidGlassSurfaceProps } from "../LiquidGlassSurface.js";
import type { LiquidGlassMapOptions } from "../../core/types.js";

it("renders the public lens settings on an empty host during SSR", () => {
	const html = renderToStaticMarkup(<LiquidGlassSurface id="lens" fillRefraction interiorLens="fisheye" />);
	const host = new DOMParser().parseFromString(html, "text/html").querySelector("liquid-glass-surface");
	expect(host?.getAttribute("fill-refraction")).toBe("true");
	expect(host?.getAttribute("interior-lens")).toBe("fisheye");
	expect(host?.childNodes.length).toBe(0);
});

type RemovedControls = "activeEdges" | "deformationX" | "deformationY";
expectTypeOf<Extract<RemovedControls, keyof LiquidGlassSurfaceProps | keyof LiquidGlassMapOptions>>().toBeNever();
