# @rawr-labs/liquid-glass

Liquid glass surface primitives for the web platform, Astro, and React. The framework-agnostic custom element owns SVG displacement and browser fallback behavior; the wrappers map typed props to it.

## Installation

```sh
pnpm add @rawr-labs/liquid-glass@0.3.3
```

Real SVG backdrop refraction runs in Chromium-based browsers that support URL filters. Other engines receive a blur and tint fallback. Blur itself requires browser support for CSS `backdrop-filter`. Always place content above the empty glass layer so text and controls stay sharp.

## Usage

### Astro

The wrapper imports the package CSS and registers the custom element. This example needs no Tailwind:

```astro
---
import { LiquidGlassSurface } from "@rawr-labs/liquid-glass/astro";
---

<section class="demo">
  <div class="glass-host">
    <LiquidGlassSurface
      id="astro-nav-glass"
      class="glass-layer"
      radius="capsule"
      bezel={1}
      fillRefraction
      interiorLens="fisheye"
      frosted={4}
    />
    <nav class="glass-content" aria-label="Example navigation">
      <strong>Brand</strong>
      <a href="#explore">Explore</a>
    </nav>
  </div>
</section>

<style>
  .demo { padding: 3rem 1rem; background: repeating-linear-gradient(45deg, #152f41 0 30px, #237a80 30px 60px); }
  .glass-host { position: relative; height: 4rem; max-width: 40rem; margin: auto; }
  .glass-layer { position: absolute; inset: 0; }
  .glass-content { position: relative; z-index: 1; box-sizing: border-box; display: flex; height: 100%; align-items: center; justify-content: space-between; padding: 0 1.5rem; color: white; font-family: system-ui, sans-serif; }
  a { color: inherit; }
</style>
```

### React

The React wrapper imports the package CSS. Use it from a client component in Next.js App Router. Save the CSS shown below as `liquid-glass-demo.css` beside the component:

```tsx
"use client";

import { LiquidGlassSurface } from "@rawr-labs/liquid-glass/react";
import "./liquid-glass-demo.css";

export function FloatingNav() {
  return (
    <section className="demo">
      <div className="glass-host">
        <LiquidGlassSurface
          id="react-nav-glass"
          className="glass-layer"
          radius="capsule"
          bezel={1}
          fillRefraction
          interiorLens="fisheye"
          frosted={4}
        />
        <nav className="glass-content" aria-label="Example navigation">
          <strong>Brand</strong>
          <a href="#explore">Explore</a>
        </nav>
      </div>
    </section>
  );
}
```

```css
.demo { padding: 3rem 1rem; background: repeating-linear-gradient(45deg, #152f41 0 30px, #237a80 30px 60px); }
.demo .glass-host { position: relative; height: 4rem; max-width: 40rem; margin: auto; }
.demo .glass-layer { position: absolute; inset: 0; }
.demo .glass-content { position: relative; z-index: 1; box-sizing: border-box; display: flex; height: 100%; align-items: center; justify-content: space-between; padding: 0 1.5rem; color: white; font-family: system-ui, sans-serif; }
.demo a { color: inherit; }
```

### HTML without a bundler or Tailwind

Save this as `index.html`, save the CSS above beside it as `liquid-glass-demo.css`, and serve the directory over HTTP. For self-hosting, copy the installed package's `dist` directory and use the same relative paths on your server.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Liquid Glass</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@rawr-labs/liquid-glass@0.3.3/dist/components/liquid-glass/core/liquid-glass.css" />
  <link rel="stylesheet" href="./liquid-glass-demo.css" />
  <script type="module" src="https://cdn.jsdelivr.net/npm/@rawr-labs/liquid-glass@0.3.3/dist/index.js"></script>
</head>
<body>
  <section class="demo">
    <div class="glass-host">
      <liquid-glass-surface
        id="html-nav-glass"
        class="glass-layer"
        radius="capsule"
        bezel="1"
        fill-refraction="true"
        interior-lens="fisheye"
        frosted="4"
      ></liquid-glass-surface>
      <nav class="glass-content" aria-label="Example navigation">
        <strong>Brand</strong>
        <a href="#explore">Explore</a>
      </nav>
    </div>
  </section>
</body>
</html>
```

### Bundler entry (Vite or similar)

Import registration and CSS once in your application entry, then use the HTML element above. Browsers cannot resolve bare package imports without a bundler or import map, and CSS belongs in a stylesheet link in plain HTML.

```ts
import "@rawr-labs/liquid-glass";
import "@rawr-labs/liquid-glass/styles.css";
```

The site Tailwind example requires Tailwind CSS v4. The HTML, CSS, Astro, and React site examples use their own CSS and a generated gradient background, so they do not require the site's image assets or theme.

## Breaking changes in 0.3.0

Every lens now uses all four edges and fixes fisheye deformation at 3 on both axes. Remove `activeEdges`, `deformationX`, and `deformationY` from Astro and React props and map options. HTML ignores the former `active-edges`, `deformation-x`, and `deformation-y` attributes. A surface previously configured with all edges and 3/3 keeps its appearance. Surfaces using the old defaults or custom values adopt the fixed settings.

## Props Reference

| Prop | HTML Attribute | Type | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `id` | `string` | **Required** | Stable DOM identifier for the host element. |
| `shape` | `shape` | `"rounded-rect"` \| `"circle"` | `"rounded-rect"` | Overall geometry of the lens. |
| `radius` | `radius` | `"capsule"` \| `number` (0–10) | `"capsule"` | Corner curvature. `"capsule"` rounds the shortest side. |
| `bezel` | `bezel` | `number` (0–10) | `5` | Width and intensity of the outer bezel edge ramp. |
| `fillRefraction` | `fill-refraction` | `boolean` | `false` | Whether optical refraction fills the interior surface or only the bezel. |
| `interiorLens` | `interior-lens` | `"linear"` \| `"fisheye"` | `"linear"` | Deformation curve for the interior surface. |
| `frosted` | `frosted` | `number` (0–10) | `0` | Blur/frosted diffusion layer strength for text readability. |
| `frostedTint` | `frosted-tint` | `"white"` \| `"black"` | `"white"` | Tint shade applied across the frosted diffusion layer. |

> **Note:** Put content in a separate layer above the glass surface (with a higher `z-index`) so that text, icons, and interactive controls remain sharp and clickable.

---

## License

MIT. See the LICENSE file included in the npm package.
