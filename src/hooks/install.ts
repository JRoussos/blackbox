import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AgentName } from "../types.js";

type CursorHook = {
	command: string;
	timeout?: number;
	matcher?: string;
};

type ClaudeHook = {
	type: "command";
	command: string;
	args?: string[];
	timeout?: number;
};

type ClaudeGroup = {
	matcher?: string;
	hooks: ClaudeHook[];
};

export function hookInvocation(): { command: string; args: string[] } {
	const here = path.dirname(fileURLToPath(import.meta.url));
	const distEntry = path.resolve(here, "..", "index.js");
	if (existsSync(distEntry)) {
		return {
			command: process.execPath,
			args: [distEntry, "hook"],
		};
	}

	const srcEntry = path.resolve(here, "..", "index.ts");
	const tsx = path.resolve(here, "..", "..", "node_modules", ".bin", "tsx");
	return {
		command: tsx,
		args: [srcEntry, "hook"],
	};
}

export function hookCommandLine(): string {
	const { command, args } = hookInvocation();
	return [command, ...args].map(shellQuote).join(" ");
}

function shellQuote(value: string): string {
	return `'${value.replace(/'/g, `'\\''`)}'`;
}

function readJson(file: string): Record<string, unknown> {
	if (!existsSync(file)) {
		return {};
	}
	return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
}

function writeJson(file: string, value: unknown): void {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, `${JSON.stringify(value, null, "\t")}\n`);
}

function hasCursorCommand(list: unknown, command: string): boolean {
	return Array.isArray(list)
		? list.some(
				(item) =>
					item &&
					typeof item === "object" &&
					(item as CursorHook).command === command,
			)
		: false;
}

export function installCursorHooks(
	root: string,
	command = hookCommandLine(),
): string {
	const file = path.join(root, ".cursor", "hooks.json");
	const current = readJson(file);
	const hooks = {
		...((current.hooks as Record<string, CursorHook[]>) || {}),
	};

	const add = (event: string, entry: CursorHook) => {
		const list = Array.isArray(hooks[event]) ? [...hooks[event]] : [];
		if (!hasCursorCommand(list, entry.command)) {
			list.push(entry);
		}
		hooks[event] = list;
	};

	add("beforeSubmitPrompt", { command, timeout: 60 });
	add("preToolUse", { command, matcher: "^Read$", timeout: 10 });
	add("afterFileEdit", { command });
	add("afterShellExecution", { command });
	add("afterMCPExecution", { command });
	add("postToolUseFailure", { command });
	add("stop", { command, timeout: 60 });

	writeJson(file, { version: current.version ?? 1, ...current, hooks });
	return file;
}

function hasClaudeCommand(
	groups: unknown,
	command: string,
	args: string[],
): boolean {
	if (!Array.isArray(groups)) {
		return false;
	}
	return groups.some((group) => {
		const hooks = (group as ClaudeGroup).hooks;
		return Array.isArray(hooks)
			? hooks.some(
					(hook) =>
						hook.command === command &&
						JSON.stringify(hook.args ?? []) === JSON.stringify(args),
				)
			: false;
	});
}

export function installClaudeHooks(
	root: string,
	invocation = hookInvocation(),
): string {
	const file = path.join(root, ".claude", "settings.json");
	const current = readJson(file);
	const hooks = {
		...((current.hooks as Record<string, ClaudeGroup[]>) || {}),
	};

	const add = (event: string, matcher?: string) => {
		const list = Array.isArray(hooks[event]) ? [...hooks[event]] : [];
		if (!hasClaudeCommand(list, invocation.command, invocation.args)) {
			list.push({
				...(matcher ? { matcher } : {}),
				hooks: [
					{
						type: "command",
						command: invocation.command,
						args: invocation.args,
						timeout: 60,
					},
				],
			});
		}
		hooks[event] = list;
	};

	add("UserPromptSubmit");
	add("PreToolUse", "Read");
	add(
		"PostToolUse",
		"Edit|Write|MultiEdit|NotebookEdit|Bash|PowerShell|mcp__.*",
	);
	add("PostToolUseFailure");
	add("Stop");

	writeJson(file, { ...current, hooks });
	return file;
}

export function installHooks(root: string, agent: AgentName): string {
	return agent === "cursor"
		? installCursorHooks(root)
		: installClaudeHooks(root);
}
