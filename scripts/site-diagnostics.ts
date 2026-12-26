import { readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { convertToTsx, DiagnosticSeverity } from "@astrojs/astro2tsx";
import { API, DiagnosticCategory, formatDiagnostics } from "typescript/async";

const config = resolve("tsconfig.site.json");
await using api = new API({ runExternalCode: true });
await using snapshot = await api.createSnapshot({ openProjects: [config] });
const project = snapshot.getConfiguredProject(config);
if (!project) throw new Error(`Could not load ${config} for site diagnostics.`);

// A mapper startup failure leaves a project that silently omits Astro suggestions.
const configDiagnostics = await project.program.getConfigFileParsingDiagnostics();
if (configDiagnostics.some(({ category }) => category === DiagnosticCategory.Error)) {
	process.stderr.write(formatDiagnostics(configDiagnostics, api));
	process.exitCode = 1;
}

// The following tsc gate stops at syntax errors. Still report type errors in other files.
if ((await project.program.getSyntacticDiagnostics()).length > 0) {
	process.stdout.write(formatDiagnostics(await project.program.getSemanticDiagnostics(), api));
}

// Filtering before the query would skip virtual client scripts inside .astro files.
const files = new Set(project.parsedCommandLine.fileNames);
const suggestions = await project.program.getSuggestionDiagnostics();
const hints = suggestions.filter(({ fileName }) => !fileName || files.has(fileName));
process.stdout.write(formatDiagnostics(hints, api));

// The content mapper forwards Astro errors to tsc, but omits all lower severities.
const levels = {
	[DiagnosticSeverity.Warning]: "warning",
	[DiagnosticSeverity.Information]: "information",
	[DiagnosticSeverity.Hint]: "hint",
};
for (const filename of files) {
	if (!filename.endsWith(".astro")) continue;
	const source = await readFile(filename, "utf8");
	const { diagnostics } = convertToTsx(source, { filename });
	for (const { severity, message, position } of diagnostics) {
		if (severity === DiagnosticSeverity.Error) continue;
		const lines = source.slice(0, position.start).split(/\r\n?|\n/);
		const location = `${relative(process.cwd(), filename)}(${lines.length},${lines[lines.length - 1].length + 1})`;
		console.log(`${location}: ${levels[severity]} astro: ${message}`);
	}
}
