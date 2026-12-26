import { execFileSync, spawnSync } from "node:child_process";
import { git } from "../git.js";
import { isGitRepo } from "../paths.js";
import { clearScreen, clock, paint, write } from "../term.js";
import type { Turn } from "../types.js";
import { ui } from "../ui.js";

export type DiffTarget = {
	id: string;
	label: string;
	hint: string;
	before: string;
	after: string;
};

export type DiffFile = {
	status: string;
	file: string;
};

function eventOf(turn: Turn, name: string) {
	return turn.events.find((event) => event.event === name);
}

function lastOf(turn: Turn, name: string) {
	return [...turn.events].reverse().find((event) => event.event === name);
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

export function fileLineCount(text: string): number {
	if (!text) {
		return 0;
	}
	const parts = text.split("\n");
	return text.endsWith("\n") ? parts.length - 1 : parts.length;
}

function snapshotText(root: string, rev: string, file: string): string | null {
	try {
		return execFileSync("git", ["show", `${rev}:${file}`], {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		});
	} catch {
		return null;
	}
}

function snapshotLineCount(root: string, rev: string, file: string): number {
	return fileLineCount(snapshotText(root, rev, file) ?? "");
}

function parseNameStatus(text: string): DiffFile[] {
	if (!text) {
		return [];
	}
	return text.split("\n").map((line) => {
		const tab = line.indexOf("\t");
		if (tab === -1) {
			return { status: "M", file: line };
		}
		return { status: line.slice(0, tab), file: line.slice(tab + 1) };
	});
}

export function listDiffFiles(
	root: string,
	before: string,
	after: string,
	file?: string,
): DiffFile[] {
	const names = git(root, [
		"-c",
		"core.quotepath=false",
		"--literal-pathspecs",
		"diff",
		"--name-status",
		"--no-renames",
		before,
		after,
		...(file ? ["--", file] : []),
	]);
	return parseNameStatus(names);
}

function changedFiles(
	root: string,
	before: string,
	after: string,
	file?: string,
): string[] {
	if (file) {
		return [file];
	}
	return listDiffFiles(root, before, after).map((item) => item.file);
}

export function fileContext(
	root: string,
	before: string,
	after: string,
	file: string,
): number {
	return Math.max(
		snapshotLineCount(root, before, file),
		snapshotLineCount(root, after, file),
		1,
	);
}

function shortRev(rev: string): string {
	return rev.slice(0, 10);
}

export function diffCommands(
	root: string,
	before: string,
	after: string,
	file?: string,
): string[] {
	const left = shortRev(before);
	const right = shortRev(after);
	return changedFiles(root, before, after, file).map((name) => {
		const context = fileContext(root, before, after, name);
		return `git diff -U${context} ${left} ${right} -- ${name}`;
	});
}

export function diffCommand(
	root: string,
	before: string,
	after: string,
	file?: string,
): string {
	return (
		diffCommands(root, before, after, file)[0] ??
		`git diff ${shortRev(before)} ${shortRev(after)}`
	);
}

export function diffTargets(turns: Turn[]): DiffTarget[] {
	const targets: DiffTarget[] = [];
	for (const [index, turn] of turns.entries()) {
		const start = eventOf(turn, "prompt");
		const end = lastOf(turn, "turn_end");
		if (!end?.before || !end.after || !(end.changed?.length ?? 0)) {
			continue;
		}
		const files = end.changed?.length ?? 0;
		targets.push({
			id: String(index),
			label: `${clock(start?.ts || turn.events[0]?.ts)}   ${preview(start?.prompt)}`,
			hint: `${files} ${files === 1 ? "file" : "files"}`,
			before: end.before,
			after: end.after,
		});
	}

	const firstBefore = turns
		.map((turn) => eventOf(turn, "prompt")?.before)
		.find((value) => Boolean(value));
	const lastAfter = [...turns]
		.reverse()
		.map((turn) => lastOf(turn, "turn_end")?.after)
		.find((value) => Boolean(value));
	if (firstBefore && lastAfter && targets.length > 1) {
		targets.unshift({
			id: "all",
			label: "Whole conversation",
			hint: `${targets.length} changed turns`,
			before: firstBefore,
			after: lastAfter,
		});
	}
	return targets;
}

function filePatch(
	root: string,
	before: string,
	after: string,
	file: string,
	color: string,
): { status: number; text: string } {
	const context = fileContext(root, before, after, file);
	const result = spawnSync(
		"git",
		[
			"--no-pager",
			"--literal-pathspecs",
			"-c",
			"core.quotepath=false",
			"diff",
			`-U${context}`,
			`--color=${color}`,
			before,
			after,
			"--",
			file,
		],
		{
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "inherit"],
		},
	);
	return {
		status: result.status ?? 1,
		text: result.stdout ?? "",
	};
}

export function printDiff(
	root: string,
	before: string,
	after: string,
	title?: string,
	file?: string,
): number {
	if (!isGitRepo(root)) {
		ui.error("Diffs need a git repository with the recorded snapshots.");
		return 1;
	}

	clearScreen();
	write(paint("Diff", "1"));
	if (title) {
		write(paint(`  ${title}`, "2"));
	}
	const commands = diffCommands(root, before, after, file);
	for (const command of commands) {
		write(paint(`  ${command}`, "2"));
	}
	write();

	const color = process.stdout.isTTY ? "always" : "never";
	const files = changedFiles(root, before, after, file);
	const patches: string[] = [];
	for (const name of files) {
		const patch = filePatch(root, before, after, name, color);
		if (patch.status !== 0) {
			ui.error("Could not read that snapshot diff.");
			return patch.status;
		}
		if (patch.text) {
			patches.push(patch.text);
		}
	}
	process.stdout.write(patches.join(""));
	return 0;
}
