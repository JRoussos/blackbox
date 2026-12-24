import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { configPath, logDir } from "./paths.js";
import type { AgentName, Config } from "./types.js";

const AGENTS = new Set<AgentName>(["cursor", "claude"]);

export function isAgentName(value: string): value is AgentName {
	return AGENTS.has(value as AgentName);
}

export function readConfig(root: string): Config | null {
	try {
		const parsed = JSON.parse(readFileSync(configPath(root), "utf8")) as {
			agent?: string;
		};
		if (parsed.agent && isAgentName(parsed.agent)) {
			return { agent: parsed.agent };
		}
	} catch {
		return null;
	}
	return null;
}

export function writeConfig(root: string, config: Config): void {
	mkdirSync(logDir(root), { recursive: true });
	writeFileSync(configPath(root), `${JSON.stringify(config, null, "\t")}\n`);
	writeFileSync(pathJoinGitignore(root), "*\n!config.json\n!.gitignore\n");
}

function pathJoinGitignore(root: string): string {
	return `${logDir(root)}/.gitignore`;
}
