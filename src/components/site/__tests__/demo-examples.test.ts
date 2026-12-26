// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { createDemoExamples } from "../demo-examples.js";

it("compiles all copied React examples against the public package types", { timeout: 30_000 }, ({ onTestFinished }) => {
	// Compile inside the package so self-references resolve through its public exports.
	const directory = mkdtempSync(join(import.meta.dirname, "copied-"));
	onTestFinished(() => rmSync(directory, { recursive: true, force: true }));

	for (const variant of ["nav", "card", "button"] as const) {
		const examples = createDemoExamples({
			id: `example-${variant}`, title: "Liquid Glass", variant,
			radius: 10, bezel: 0.5, frosted: 4, version: "0.2.0",
		});
		const code = examples.find((example) => example.label === "React")?.code;
		if (!code) throw new Error(`React usage example is missing for ${variant}.`);
		writeFileSync(join(directory, `${variant}.tsx`), code);
	}

	writeFileSync(join(directory, "tsconfig.json"), JSON.stringify({
		extends: resolve("tsconfig.json"),
		include: ["*.tsx", resolve("src/global.d.ts")],
	}));
	const result = spawnSync(process.execPath, [
		resolve("node_modules/typescript/bin/tsc"), "--noEmit", "--project", directory,
	], { encoding: "utf8" });
	if (result.error) throw result.error;
	expect(result.status, result.stdout + result.stderr).toBe(0);
});
