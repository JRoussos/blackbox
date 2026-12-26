import { isAgentName, writeConfig } from "./config.js";
import { installHooks } from "./hooks/install.js";
import { isGitRepo } from "./paths.js";
import { choose } from "./select.js";
import type { AgentName } from "./types.js";
import { ui } from "./ui.js";

export async function runSetup(
	root: string,
	flags: { agent?: string } = {},
): Promise<void> {
	if (process.stdin.isTTY) {
		ui.start(`

██████╗ ██╗      █████╗  ██████╗██╗  ██╗██████╗  ██████╗ ██╗  ██╗
██╔══██╗██║     ██╔══██╗██╔════╝██║ ██╔╝██╔══██╗██╔═══██╗╚██╗██╔╝
██████╔╝██║     ███████║██║     █████╔╝ ██████╔╝██║   ██║ ╚███╔╝ 
██╔══██╗██║     ██╔══██║██║     ██╔═██╗ ██╔══██╗██║   ██║ ██╔██╗ 
██████╔╝███████╗██║  ██║╚██████╗██║  ██╗██████╔╝╚██████╔╝██╔╝ ██╗
╚═════╝ ╚══════╝╚═╝  ╚═╝ ╚═════╝╚═╝  ╚═╝╚═════╝  ╚═════╝ ╚═╝  ╚═╝
    `);
	}
	const agent = await resolveAgent(flags.agent);
	const config = { agent };

	writeConfig(root, config);
	const hookFile = installHooks(root, agent);

	const lines = [
		`Agent:   ${agent}`,
		`Hooks:   ${hookFile}`,
		`Config:  .blackbox/config.json`,
	];
	if (!isGitRepo(root)) {
		lines.push(
			"This folder is not a git repository, so snapshots will be skipped.",
		);
	}
	ui.ready(lines);
}

async function resolveAgent(flag?: string): Promise<AgentName> {
	if (flag) {
		if (!isAgentName(flag)) {
			throw new Error("Use --agent cursor or --agent claude.");
		}
		return flag;
	}
	if (!process.stdin.isTTY) {
		throw new Error("No config found. Re-run with --agent cursor|claude.");
	}
	const agent = await choose("Which agent do you use?", [
		{ value: "cursor", label: "Cursor" },
		{ value: "claude", label: "Claude Code" },
	]);
	if (!isAgentName(agent)) {
		throw new Error("Use --agent cursor or --agent claude.");
	}
	return agent;
}
