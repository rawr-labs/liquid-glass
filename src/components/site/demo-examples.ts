interface DemoExampleOptions {
	id: string;
	title: string;
	variant: "nav" | "card" | "button";
	radius: number;
	bezel: number;
	frosted: number;
	version: string;
}

export function createDemoExamples({ id, title, variant, radius, bezel, frosted, version }: DemoExampleOptions) {
	const isButton = variant === "button";
	const shape = "rounded-rect";
	const hostClass = isButton
		? "relative grid size-24 place-items-center"
		: variant === "card"
			? "relative min-h-64"
			: "relative h-18";
	const contentMarkup = isButton
		? `<span>${title}</span>`
		: `<strong>${title}</strong>
  <span class="hidden text-sm font-semibold text-white/76 lg:inline">One filtered layer</span>`;
	const standaloneContentMarkup = isButton
		? `<span>${title}</span>`
		: `<strong>${title}</strong>
  <span class="glass-content__detail">One filtered layer</span>`;
	const standaloneHostClass = isButton
		? "glass-host glass-host--button"
		: variant === "card"
			? "glass-host glass-host--card"
			: "glass-host glass-host--nav";
	const standaloneContentClass = isButton
		? "glass-content glass-content--button"
		: variant === "card"
			? "glass-content glass-content--card"
			: "glass-content glass-content--nav";
	const contentClass = isButton
		? "relative z-10 text-sm font-black"
		: variant === "card"
			? "relative z-10 flex min-h-64 items-start justify-between p-12 text-white"
			: "relative z-10 flex h-full items-center justify-between px-5 text-white";
	const canvasClass =
		"relative h-[clamp(22rem,52vw,34rem)] w-full overflow-clip rounded-lg bg-[repeating-linear-gradient(45deg,#152f41_0px,#152f41_30px,#237a80_30px,#237a80_60px)]";
	const staticExampleClass =
		variant === "card"
			? "absolute left-1/2 top-14 z-10 w-[min(28rem,calc(100%-2.5rem))] -translate-x-1/2"
			: variant === "button"
				? "absolute left-8 top-18 z-10"
				: "absolute left-5 top-18 z-10 w-[min(46rem,calc(100%-2.5rem))]";
	const cssSurfaceRules =
		variant === "card"
			? `  position: absolute;
  left: 50%;
  top: 3.5rem;
  z-index: 10;
  width: min(28rem, calc(100% - 2.5rem));
  transform: translateX(-50%);`
			: variant === "button"
				? `  position: absolute;
  left: 2rem;
  top: 4.5rem;
  z-index: 10;`
				: `  position: absolute;
  left: 1.25rem;
  top: 4.5rem;
  z-index: 10;
  width: min(46rem, calc(100% - 2.5rem));`;
	const propRows = [
		["id", `"${id}"`],
		["shape", `"${shape}"`],
		["radius", typeof radius === "number" ? String(radius) : `"${radius}"`],
		["bezel", String(bezel)],
		["fillRefraction", "true"],
		["interiorLens", `"fisheye"`],
		["frosted", String(frosted)],
		["frostedTint", `"white"`],
	] as const;
	const htmlAttributes = `id="${id}"
    class="absolute inset-0"
    shape="${shape}"
    radius="${radius}"
    bezel="${bezel}"
    fill-refraction="true"
    interior-lens="fisheye"
    frosted="${frosted}"
    frosted-tint="white"`;
	const standaloneHtmlAttributes = htmlAttributes.replace(
		'class="absolute inset-0"',
		'class="glass-layer"',
	);
	const astroProps = `id="${id}"
    class="absolute inset-0"
    shape="${shape}"
    radius={${typeof radius === "number" ? radius : `"${radius}"`}}
    bezel={${bezel}}
    fillRefraction={true}
    interiorLens="fisheye"
    frosted={${frosted}}
    frostedTint="white"`;
	const reactProps = `id="${id}"
        className="absolute inset-0"
        shape="${shape}"
        radius={${typeof radius === "number" ? radius : `"${radius}"`}}
        bezel={${bezel}}
        fillRefraction={true}
        interiorLens="fisheye"
        frosted={${frosted}}
        frostedTint="white"`;
	return [
		{
			label: "HTML",
			code: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@rawr-labs/liquid-glass@${version}/dist/components/liquid-glass/core/liquid-glass.css" />
  <link rel="stylesheet" href="./liquid-glass-demo.css" />
  <script type="module" src="https://cdn.jsdelivr.net/npm/@rawr-labs/liquid-glass@${version}/dist/index.js"></script>
</head>
<body>
<section class="demo-frame">
  <div class="demo-surface">
    <div class="${standaloneHostClass}">
      <liquid-glass-surface
      ${standaloneHtmlAttributes}
      ></liquid-glass-surface>
      <div class="${standaloneContentClass}">
        ${standaloneContentMarkup}
      </div>
    </div>
  </div>
</section>
</body>
</html>`,
		},
		{
			label: "CSS",
			code: `.demo-frame, .demo-frame * {
  box-sizing: border-box;
}

.demo-frame {
  font-family: system-ui, sans-serif;
  background: repeating-linear-gradient(45deg, #152f41 0px, #152f41 30px, #237a80 30px, #237a80 60px);
  position: relative;
  width: 100%;
  height: clamp(22rem, 52vw, 34rem);
  overflow: clip;
  border-radius: 0.5rem;
}

.glass-host {
  position: relative;
  height: 4.5rem;
}

.glass-host--card {
  height: auto;
  min-height: 16rem;
}

.glass-host--button {
  display: grid;
  width: 6rem;
  height: 6rem;
  place-items: center;
}

.glass-layer {
  position: absolute;
  inset: 0;
}

.glass-content {
  position: relative;
  z-index: 10;
  color: white;
}

.glass-content--nav {
  display: flex;
  height: 100%;
  align-items: center;
  justify-content: space-between;
  padding-inline: 1.25rem;
}

.glass-content--card {
  display: flex;
  min-height: 16rem;
  align-items: flex-start;
  justify-content: space-between;
  padding: 3rem;
}

.glass-content--button {
  font-size: 0.875rem;
  font-weight: 900;
}

.glass-content__detail {
  display: none;
  font-size: 0.875rem;
  font-weight: 600;
  color: rgb(255 255 255 / 76%);
}

@media (min-width: 64rem) {
  .glass-content__detail {
    display: inline;
  }
}

.demo-surface {
${cssSurfaceRules}
}`,
		},
		{
			label: "Tailwind",
			code: `<!-- In a Vite HTML entry with Tailwind CSS v4 configured -->
<script type="module">
  import "@rawr-labs/liquid-glass";
  import "@rawr-labs/liquid-glass/styles.css";
</script>

<section class="${canvasClass}">
  <div class="${staticExampleClass}">
    <div class="${hostClass}">
      <liquid-glass-surface
      ${htmlAttributes}
      ></liquid-glass-surface>
      <div class="${contentClass}">
        ${contentMarkup}
      </div>
    </div>
  </div>
</section>`,
		},
		{
			label: "TypeScript",
			code: `import type { LiquidGlassProps } from "@rawr-labs/liquid-glass";

export const ${id.replaceAll("-", "")}Props: LiquidGlassProps = {
  ${propRows.map(([name, value]) => `${name}: ${value}`).join(",\n  ")},
};`,
		},
		{
			label: "Astro",
			code: `---
import { LiquidGlassSurface } from "@rawr-labs/liquid-glass/astro";
import "./liquid-glass-demo.css";
---

<section class="demo-frame">
  <div class="demo-surface">
    <div class="${standaloneHostClass}">
      <LiquidGlassSurface
      ${astroProps.replace('class="absolute inset-0"', 'class="glass-layer"')}
      />
      <div class="${standaloneContentClass}">
        ${standaloneContentMarkup}
      </div>
    </div>
  </div>
</section>`,
		},
		{
			label: "React",
			code: `"use client";

import { LiquidGlassSurface } from "@rawr-labs/liquid-glass/react";
import "./liquid-glass-demo.css";

export function ${variant === "nav" ? "NavigationSurface" : variant === "card" ? "CardSurface" : "ActionSurface"}() {
  return (
    <section className="demo-frame">
      <div className="demo-surface">
        <div className="${standaloneHostClass}">
          <LiquidGlassSurface
          ${reactProps.replace('className="absolute inset-0"', 'className="glass-layer"')}
          />
          <div className="${standaloneContentClass}">
            ${standaloneContentMarkup.replaceAll("class=", "className=")}
          </div>
        </div>
      </div>
    </section>
  );
}`,
		},
	];
}
