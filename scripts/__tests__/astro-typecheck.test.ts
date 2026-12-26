// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it, onTestFinished } from "vitest";

function createSiteProject(mapper?: string) {
	const directory = mkdtempSync(join(import.meta.dirname, "astro-check-"));
	onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
	writeFileSync(join(directory, "tsconfig.site.json"), JSON.stringify({
		extends: resolve("tsconfig.site.json"),
		include: ["*.astro", "*.ts"],
		contentMappers: mapper ? [{ package: mapper, extensions: [".astro"] }] : undefined,
	}));
	return directory;
}

function runDiagnostics(directory: string) {
	const result = spawnSync(process.execPath, [resolve("scripts/site-diagnostics.ts")], {
		cwd: directory, encoding: "utf8",
	});
	if (result.error) throw result.error;
	return result;
}

function siteDiagnostics(directory: string) {
	const result = runDiagnostics(directory);
	expect(result.status, result.stderr).toBe(0);
	return result.stdout;
}

it("fails when the mapper cannot start instead of reporting an empty hint list", { timeout: 30_000 }, () => {
	const directory = createSiteProject("@astrojs/missing-mapper");
	writeFileSync(join(directory, "Probe.astro"), "<p>Example</p>");
	const result = runDiagnostics(directory);
	expect(result.status).toBe(1);
	expect(result.stderr).toContain("@astrojs/missing-mapper");
});

it("reports Astro frontmatter, template and client script errors through tsc", { timeout: 30_000 }, () => {
	const directory = createSiteProject();
	writeFileSync(join(directory, "Probe.astro"), `---
interface Props { title: string }
const invalid: number = Astro.props.title;
---
<p>{Astro.props.title.toFixed()}</p>
<script>
	document.querySelector("p").focus();
</script>`);

	const result = spawnSync(process.execPath, [
		resolve("node_modules/typescript/bin/tsc"), "--noEmit", "--runExternalCode", "--project", join(directory, "tsconfig.site.json"),
	], { encoding: "utf8" });
	if (result.error) throw result.error;
	expect(result.status).not.toBe(0);
	expect(result.stdout).toMatch(/Probe\.astro\(3,\d+\): error TS2322/);
	expect(result.stdout).toMatch(/Probe\.astro\(5,\d+\): error TS2551/);
	expect(result.stdout).toMatch(/Probe\.astro\(7,\d+\): error TS2531/);
});

it("reports type errors even when another Astro file has a syntax error", { timeout: 30_000 }, () => {
	const directory = createSiteProject();
	writeFileSync(join(directory, "Broken.astro"), "<h1></h2>");
	writeFileSync(join(directory, "ValidMarkup.astro"), "<script>const x: number = false;</script>");
	expect(siteDiagnostics(directory)).toMatch(/ValidMarkup\.astro\(1,\d+\): error TS2322/);
});

it("keeps TypeScript suggestions and Astro warnings non-blocking at their source locations", { timeout: 30_000 }, () => {
	const directory = createSiteProject();
	writeFileSync(join(directory, "Client.ts"), `/** @deprecated Use current() */
export function legacy() {}
legacy();`);
	writeFileSync(join(directory, "Probe.astro"), `---
const unusedFront = 0;
const title = "Visible";
---
<p>{title}</p>
<script>
	const unusedClient = 0;
	document.execCommand("copy");
</script>
<!--`);

	const output = siteDiagnostics(directory);
	expect(output).toContain("Client.ts(3,1): suggestion TS6387");
	expect(output).toContain("Probe.astro(2,7): suggestion TS6133");
	expect(output).toContain("Probe.astro(7,8): suggestion TS6133");
	expect(output).toContain("Probe.astro(8,11): suggestion TS6387");
	expect(output).toContain("Probe.astro(10,1): warning astro: Unterminated comment");
	expect(output).not.toContain("'title' is declared");
});
