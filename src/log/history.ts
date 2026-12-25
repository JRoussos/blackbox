import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { printDiff } from "../diff/show.js";
import { logDir, relativeToRoot, safeName } from "../paths.js";
import { choose, search } from "../select.js";
import {
	clearScreen,
	clock,
	paint,
	termWidth,
	wrapText,
	write,
} from "../term.js";
import type { AgentName, LogEvent, Turn } from "../types.js";
import { showPromptBox } from "./show.js";
import { listLogs, readTurns } from "./store.js";

export type FileChange = {
	id: string;
	conversation: string;
	promptId: string;
	ts: string;
	prompt: string;
	logged: boolean;
	status: string;
	file: string;
	before: string | null;
	after: string | null;
	edited: boolean;
	commands: string[];
};

function eventOf(turn: Turn, name: string): LogEvent | undefined {
	return turn.events.find((event) => event.event === name);
}

function lastOf(turn: Turn, name: string): LogEvent | undefined {
	return [...turn.events].reverse().find((event) => event.event === name);
}

function unique(items: string[]): string[] {
	return [...new Set(items.filter(Boolean))];
}

function preview(prompt: string | undefined): string {
	const text = String(prompt || "")
		.replace(/\s+/gu, " ")
		.trim();
	if (!text) {
		return "(prompt not logged)";
	}
	return text.length > 56 ? `${text.slice(0, 53)}...` : text;
}

export function hasConversation(root: string, id: string): boolean {
	return existsSync(path.join(logDir(root), `${safeName(id)}.jsonl`));
}

export function looksLikeFilePath(root: string, value: string): boolean {
	if (!value) {
		return false;
	}
	const absolute = path.resolve(value);
	try {
		if (existsSync(absolute) && statSync(absolute).isFile()) {
			return true;
		}
	} catch {
		// Fall through to path-shape checks.
	}
	const relative = relativeToRoot(root, value);
	const base = path.basename(value);
	return (
		value.includes("/") ||
		value.includes("\\") ||
		relative.includes("/") ||
		base.startsWith(".") ||
		/\.[A-Za-z0-9._-]+$/u.test(base)
	);
}

export function resolveQueryPath(root: string, value: string): string {
	return relativeToRoot(root, path.resolve(value));
}

export function parseChanged(entry: string): { status: string; file: string } {
	const space = entry.indexOf(" ");
	if (space === -1) {
		return { status: "", file: entry };
	}
	return {
		status: entry.slice(0, space),
		file: entry.slice(space + 1),
	};
}

function sameFile(left: string, right: string): boolean {
	return left.replaceAll("\\", "/") === right.replaceAll("\\", "/");
}

function turnChange(
	turn: Turn,
	file: string,
): { status: string; before: string | null; after: string | null } | null {
	const end = lastOf(turn, "turn_end");
	const edited = turn.events.some(
		(event) => event.event === "edit" && sameFile(event.file || "", file),
	);
	if (Array.isArray(end?.changed)) {
		const match = end.changed
			.map(parseChanged)
			.find((item) => sameFile(item.file, file));
		if (!match) {
			return null;
		}
		return {
			status: match.status || "M",
			before: end.before ?? null,
			after: end.after ?? null,
		};
	}
	if (edited) {
		return {
			status: "M",
			before: end?.before ?? null,
			after: end?.after ?? null,
		};
	}
	return null;
}

export function fileHistory(root: string, file: string): FileChange[] {
	const changes: FileChange[] = [];
	for (const logFile of listLogs(root)) {
		const conversation = path.basename(logFile, ".jsonl");
		for (const turn of readTurns(logFile)) {
			const match = turnChange(turn, file);
			if (!match) {
				continue;
			}
			const start = eventOf(turn, "prompt");
			changes.push({
				id: `${conversation}:${turn.promptId}`,
				conversation,
				promptId: turn.promptId,
				ts: start?.ts || turn.events[0]?.ts || "",
				prompt: start?.prompt || "(prompt not logged)",
				logged: Boolean(start?.prompt),
				status: match.status,
				file,
				before: match.before,
				after: match.after,
				edited: turn.events.some(
					(event) => event.event === "edit" && sameFile(event.file || "", file),
				),
				commands: unique(
					turn.events
						.filter((event) => event.event === "command")
						.map((event) => event.command || ""),
				),
			});
		}
	}
	return changes.sort((a, b) => a.ts.localeCompare(b.ts));
}

function agentTitle(agent: AgentName): string {
	return agent === "claude" ? "Claude Code" : "Cursor Agent";
}

function statusLabel(status: string): string {
	if (status === "A") {
		return "added";
	}
	if (status === "D") {
		return "deleted";
	}
	if (status === "M") {
		return "modified";
	}
	return status || "changed";
}

function statusColor(status: string): string {
	if (status === "A") {
		return "32";
	}
	if (status === "D") {
		return "31";
	}
	if (status === "M") {
		return "33";
	}
	return "2";
}

function showBlock(label: string, lines: string[], color: string): void {
	if (!lines.length) {
		return;
	}
	const gutter = "    ";
	const width = termWidth() - gutter.length;
	write(`  ${paint(label, color)}`);
	for (const line of lines) {
		for (const part of wrapText(line, width)) {
			write(gutter + part);
		}
	}
	write();
}

export function showFileHistory(
	agent: AgentName,
	file: string,
	changes: FileChange[],
): void {
	clearScreen();
	write(paint(agentTitle(agent), "1"));
	write(paint(`  ${file}`, "2"));
	write();

	if (!changes.length) {
		write(paint("  No recorded changes for this file.", "2"));
		write();
		return;
	}

	for (const change of changes) {
		showPromptBox(
			`${clock(change.ts)}   ${change.conversation}`,
			change.prompt,
			change.logged,
		);
		write(
			`  ${paint(change.status, statusColor(change.status))}  ${statusLabel(change.status)}`,
		);
		write();
		if (change.edited) {
			showBlock("edited", [change.file], "33");
		} else {
			showBlock("ran", change.commands, "34");
		}
		if (change.before && change.after) {
			showBlock(
				"diff",
				[
					`git diff ${change.before.slice(0, 10)} ${change.after.slice(0, 10)} -- ${change.file}`,
				],
				"2",
			);
		}
	}
}

function isInteractive(): boolean {
	return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

async function nextAction(
	choices: { value: string; label: string }[],
): Promise<string> {
	try {
		return await choose("What next?", choices);
	} catch (error) {
		if (error instanceof Error && error.message === "Cancelled.") {
			return "quit";
		}
		throw error;
	}
}

async function viewFileDiff(
	root: string,
	file: string,
	changes: FileChange[],
): Promise<string> {
	const targets = changes.filter((change) => change.before && change.after);
	if (!targets.length) {
		write();
		write(paint("  No snapshot diff found for this file.", "2"));
		write();
		return "history";
	}

	let target = targets[0];
	if (targets.length > 1) {
		try {
			clearScreen();
			const selected = await search(
				"Which change should I open?",
				targets.map((item) => ({
					value: item.id,
					label: `${clock(item.ts)}   ${preview(item.prompt)}`,
					hint: `${item.status}  ${item.conversation}`,
				})),
				"Type to filter changes",
			);
			target = targets.find((item) => item.id === selected) ?? target;
		} catch (error) {
			if (error instanceof Error && error.message === "Cancelled.") {
				return "history";
			}
			throw error;
		}
	}

	if (!target?.before || !target.after) {
		return "history";
	}
	printDiff(
		root,
		target.before,
		target.after,
		`${clock(target.ts)}   ${preview(target.prompt)}`,
		file,
	);
	return nextAction([
		{ value: "history", label: "Back to file history" },
		{ value: "diff", label: "View another change" },
		{ value: "quit", label: "Quit" },
	]);
}

export async function browseFileHistory(
	root: string,
	agent: AgentName,
	query: string,
): Promise<void> {
	const file = resolveQueryPath(root, query);
	if (!file) {
		throw new Error("Give a file path to look up.");
	}
	const changes = fileHistory(root, file);
	if (!changes.length) {
		throw new Error(`No recorded changes for ${file}.`);
	}

	showFileHistory(agent, file, changes);
	if (!isInteractive()) {
		return;
	}

	let action = await nextAction([
		{ value: "diff", label: "View a diff" },
		{ value: "quit", label: "Quit" },
	]);
	while (action === "diff" || action === "history") {
		if (action === "history") {
			showFileHistory(agent, file, changes);
			action = await nextAction([
				{ value: "diff", label: "View a diff" },
				{ value: "quit", label: "Quit" },
			]);
			continue;
		}
		action = await viewFileDiff(root, file, changes);
	}
}
