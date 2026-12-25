import { spawnSync } from "node:child_process";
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
	const command = file
		? `git diff ${before.slice(0, 10)} ${after.slice(0, 10)} -- ${file}`
		: `git diff ${before.slice(0, 10)} ${after.slice(0, 10)}`;
	write(paint(`  ${command}`, "2"));
	write();

	const color = process.stdout.isTTY ? "always" : "never";
	const args = [
		"--literal-pathspecs",
		"-c",
		"core.quotepath=false",
		"diff",
		`--color=${color}`,
		before,
		after,
	];
	if (file) {
		args.push("--", file);
	}
	const result = spawnSync("git", args, {
		cwd: root,
		stdio: "inherit",
	});

	if (result.status !== 0) {
		ui.error("Could not read that snapshot diff.");
		return result.status ?? 1;
	}
	return 0;
}
