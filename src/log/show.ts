import { existsSync } from "node:fs";
import path from "node:path";
import { diffTargets, printDiff } from "../diff/show.js";
import { safeName } from "../paths.js";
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
import { listLogSummaries, listLogs, readTurns } from "./store.js";

function unique(items: string[]): string[] {
	return [...new Set(items.filter(Boolean))];
}

function eventOf(turn: Turn, name: string): LogEvent | undefined {
	return turn.events.find((event) => event.event === name);
}

function lastOf(turn: Turn, name: string): LogEvent | undefined {
	return [...turn.events].reverse().find((event) => event.event === name);
}

function agentTitle(agent: AgentName): string {
	return agent === "claude" ? "Claude Code" : "Cursor Agent";
}

function showBlock(
	label: string,
	lines: string[],
	labelColor: string,
	valueColor = "",
): void {
	if (!lines.length) {
		return;
	}
	const width = termWidth();
	const gutter = "    ";
	write(`  ${paint(label, labelColor)}`);
	for (const line of lines) {
		const wrapped = wrapText(line, width - gutter.length);
		for (const part of wrapped) {
			write(gutter + paint(part, valueColor));
		}
	}
	write();
}

function showChanged(items: string[]): void {
	if (!items.length) {
		return;
	}
	write(`  ${paint("changed", "32")}`);
	const gutter = "    ";
	const width = termWidth() - gutter.length - 3;
	for (const item of items) {
		const space = item.indexOf(" ");
		const status = space === -1 ? item : item.slice(0, space);
		const name = space === -1 ? item : item.slice(space + 1);
		const mark =
			status === "A"
				? "32"
				: status === "M"
					? "33"
					: status === "D"
						? "31"
						: "2";
		const wrapped = wrapText(name || item, width);
		for (const [index, part] of wrapped.entries()) {
			if (index === 0) {
				write(`${gutter}${paint(status, mark)}  ${part}`);
			} else {
				write(`${gutter}   ${part}`);
			}
		}
	}
	write();
}

export function showPromptBox(
	when: string,
	text: string,
	logged: boolean,
): void {
	const inner = Math.min(termWidth(), 72) - 2;
	const textWidth = Math.max(24, inner - 2);

	const row = (content: string, code: string) => {
		const padded = ` ${content}`.padEnd(inner);
		return `${paint("│", "2")}${paint(padded, code)}${paint("│", "2")}`;
	};

	write(paint(`╭${"─".repeat(inner)}╮`, "2"));
	write(row(when, "2"));
	for (const part of wrapText(text, textWidth)) {
		write(row(part, logged ? "1" : "2"));
	}
	write(paint(`╰${"─".repeat(inner)}╯`, "2"));
	write();
}

export function resolveLogFile(root: string, conversation?: string): string {
	if (conversation) {
		const file = path.join(
			root,
			".agent-log",
			`${safeName(conversation)}.jsonl`,
		);
		if (!existsSync(file)) {
			throw new Error(`No log found for ${conversation}.`);
		}
		return file;
	}
	const logs = listLogs(root);
	const latest = logs.at(-1);
	if (!latest) {
		throw new Error("No log found. Run this from your project folder.");
	}
	return latest;
}

export async function pickConversation(root: string): Promise<string> {
	const logs = listLogSummaries(root);
	if (!logs.length) {
		throw new Error("No log found. Run this from your project folder.");
	}
	if (!process.stdin.isTTY || !process.stdout.isTTY) {
		const latest = logs[0];
		if (!latest) {
			throw new Error("No log found. Run this from your project folder.");
		}
		return latest.id;
	}

	clearScreen();
	return search(
		"Which log should I open?",
		logs.map((log) => ({
			value: log.id,
			label: `${clock(log.ts) || "unknown time"}   ${log.prompt}`,
			hint: `${log.id}   ${log.turns} ${log.turns === 1 ? "turn" : "turns"}`,
		})),
	);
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

async function viewDiff(root: string, conversation: string): Promise<string> {
	const turns = readTurns(resolveLogFile(root, conversation));
	const targets = diffTargets(turns);
	if (!targets.length) {
		write();
		write(paint("  No changed turn found to diff.", "2"));
		write();
		return "conversation";
	}

	let target = targets[0];
	if (targets.length > 1) {
		try {
			clearScreen();
			const selected = await search(
				"Which diff should I open?",
				targets.map((item) => ({
					value: item.id,
					label: item.label,
					hint: item.hint,
				})),
				"Type to filter diffs",
			);
			target = targets.find((item) => item.id === selected) ?? target;
		} catch (error) {
			if (error instanceof Error && error.message === "Cancelled.") {
				return "conversation";
			}
			throw error;
		}
	}

	if (!target) {
		return "conversation";
	}
	printDiff(root, target.before, target.after, target.label);
	return nextAction([
		{ value: "conversation", label: "Back to conversation" },
		{ value: "diff", label: "View another diff" },
		{ value: "list", label: "Back to conversation list" },
		{ value: "quit", label: "Quit" },
	]);
}

export async function browseLogs(
	root: string,
	agent: AgentName,
	conversation?: string,
): Promise<void> {
	let current = conversation;
	while (true) {
		const id = current ?? (await pickConversation(root));
		current = id;
		showLog(root, agent, id);
		if (!isInteractive()) {
			return;
		}

		let action = await nextAction([
			{ value: "diff", label: "View a diff" },
			{ value: "list", label: "Back to conversation list" },
			{ value: "quit", label: "Quit" },
		]);
		while (action === "diff" || action === "conversation") {
			if (action === "conversation") {
				showLog(root, agent, id);
				action = await nextAction([
					{ value: "diff", label: "View a diff" },
					{ value: "list", label: "Back to conversation list" },
					{ value: "quit", label: "Quit" },
				]);
				continue;
			}
			action = await viewDiff(root, id);
		}
		if (action === "quit") {
			return;
		}
		current = undefined;
	}
}

export function showLog(
	root: string,
	agent: AgentName,
	conversation?: string,
): void {
	const file = resolveLogFile(root, conversation);
	const turns = readTurns(file);

	clearScreen();
	write(paint(agentTitle(agent), "1"));
	write(paint(`  ${path.basename(file, ".jsonl")}`, "2"));
	write();

	for (const turn of turns) {
		const start = eventOf(turn, "prompt");
		const end = lastOf(turn, "turn_end");
		const prompt = start?.prompt || "(prompt not logged)";
		showPromptBox(
			clock(start?.ts || turn.events[0]?.ts),
			prompt,
			Boolean(start?.prompt),
		);

		showBlock(
			"read",
			unique(
				turn.events
					.filter((event) => event.event === "read")
					.map((event) => event.file || ""),
			),
			"36",
		);
		showBlock(
			"edited",
			unique(
				turn.events
					.filter((event) => event.event === "edit")
					.map((event) => event.file || ""),
			),
			"33",
		);
		showBlock(
			"ran",
			unique(
				turn.events
					.filter((event) => event.event === "command")
					.map((event) => event.command || ""),
			),
			"34",
		);
		showBlock(
			"mcp",
			unique(
				turn.events
					.filter((event) => event.event === "mcp")
					.map((event) => `${event.server || ""}  ${event.tool || ""}`.trim()),
			),
			"35",
		);
		showBlock(
			"failed",
			unique(
				turn.events
					.filter((event) => event.event === "failure")
					.map((event) =>
						[event.tool, event.reason, event.error || event.target]
							.filter(Boolean)
							.join("  "),
					),
			),
			"31",
			"31",
		);
		showChanged(end?.changed || []);
		if (end?.before && end.after) {
			showBlock(
				"diff",
				[`git diff ${end.before.slice(0, 10)} ${end.after.slice(0, 10)}`],
				"2",
				"2",
			);
		}
	}
}
