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
import { findProjectRoot } from "./paths.js";
import { runSetup } from "./setup.js";
import { ui } from "./ui.js";

type Flags = {
	agent?: string;
	help?: boolean;
};

export async function run(argv: string[]): Promise<number> {
	const { command, flags } = parseArgs(argv);
	const root = findProjectRoot();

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
		ui.error("No config found. Run agent-log init in this repository.");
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
		"agent-log                 Setup on first run, otherwise pick a log",
		"agent-log [id]            Open one conversation",
		"                          After a log, view a diff, return to the list, or quit",
		"agent-log [file]          Show which prompts changed a file",
		"                          After the history, view a file diff or quit",
		"agent-log init            Choose Cursor or Claude Code and install hooks",
		"agent-log hook            Hook entrypoint; reads one JSON event from stdin",
	]);
}
