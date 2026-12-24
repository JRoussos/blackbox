#!/usr/bin/env node
import { run } from "./cli.js";
import { ui } from "./ui.js";

try {
	const code = await run(process.argv.slice(2));
	process.exitCode = code;
} catch (error) {
	const message = error instanceof Error ? error.message : String(error);
	if (message !== "Cancelled.") {
		ui.error(message);
	}
	process.exitCode = 1;
}
