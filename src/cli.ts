import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readConfig } from "./config.js";
import { handleHookPayload, readStdin } from "./hooks/handle.js";
import {
	browseFileHistory,
	fileHistory,
	hasConversation,
	looksLikeFilePath,
	resolveQueryPath,
} from "./log/history.js";
import { browseLogs } from "./log/show.js";
import { findProjectRoot, migrateLegacyStore } from "./paths.js";
import { runSetup } from "./setup.js";
import { ui } from "./ui.js";

type Flags = {
	agent?: string;
	help?: boolean;
	version?: boolean;
};

export async function run(argv: string[]): Promise<number> {
	const { command, flags } = parseArgs(argv);
	const root = findProjectRoot();
	migrateLegacyStore(root);

	if (flags.version || command === "version") {
		printVersion();
		return 0;
	}

	if (flags.help || command === "help") {
		printHelp();
		return 0;
	}

	if (command === "hook") {
		const payload = await readStdin();
		const result = handleHookPayload(payload);
		if (result.reply) {
			process.stdout.write(`${JSON.stringify(result.reply)}\n`);
		}
		return 0;
	}

	if (command === "init" || (!command && !readConfig(root))) {
		await runSetup(root, flags);
		return 0;
	}

	const config = readConfig(root);
	if (!config) {
		ui.error("No config found. Run blackbox init in this repository.");
		return 1;
	}

	if (command && !hasConversation(root, command)) {
		const file = resolveQueryPath(root, command);
		if (
			looksLikeFilePath(root, command) ||
			fileHistory(root, file).length > 0
		) {
			await browseFileHistory(root, config.agent, command);
			return 0;
		}
	}

	await browseLogs(root, config.agent, command);
	return 0;
}

function parseArgs(argv: string[]): {
	command?: string;
	flags: Flags;
} {
	const flags: Flags = {};
	const rest: string[] = [];
	for (let index = 0; index < argv.length; index += 1) {
		const value = argv[index];
		if (value === "--help" || value === "-h") {
			flags.help = true;
		} else if (value === "--version" || value === "-v") {
			flags.version = true;
		} else if (value === "--agent") {
			flags.agent = argv[index + 1];
			index += 1;
		} else if (value) {
			rest.push(value);
		}
	}
	return { command: rest[0], flags };
}

function printHelp(): void {
	ui.help([
		"blackbox                  Setup on first run, otherwise pick a log",
		"blackbox [id]             Open one conversation",
		"                          After a log, view a diff, return to the list, or quit",
		"blackbox [file]           Show which prompts changed a file",
		"                          After the history, view a file diff or quit",
		"blackbox init             Choose Cursor or Claude Code and install hooks",
		"blackbox hook             Hook entrypoint; reads one JSON event from stdin",
		"blackbox --version        Print the package version",
	]);
}

function printVersion(): void {
	const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
	const parsed = JSON.parse(
		readFileSync(path.join(root, "package.json"), "utf8"),
	) as { version?: string };
	process.stdout.write(`${parsed.version || "0.0.0"}\n`);
}
