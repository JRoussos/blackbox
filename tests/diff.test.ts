import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	diffCommand,
	diffCommands,
	diffTargets,
	fileContext,
	fileLineCount,
	listDiffFiles,
} from "../src/diff/show.js";
import { snapshot } from "../src/log/snapshot.js";
import type { Turn } from "../src/types.js";

function git(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

describe("diffTargets", () => {
	it("lists changed turns and a whole-conversation target", () => {
		const turns: Turn[] = [
			{
				promptId: "one",
				events: [
					{
						ts: "2026-12-22T13:34:58+02:00",
						prompt_id: "one",
						event: "prompt",
						prompt: "edit ignore file",
						before: "aaa",
					},
					{
						ts: "2026-12-22T13:36:18+02:00",
						prompt_id: "one",
						event: "turn_end",
						before: "aaa",
						after: "bbb",
						changed: ["M .vercelignore"],
					},
				],
			},
			{
				promptId: "two",
				events: [
					{
						ts: "2026-12-22T13:40:00+02:00",
						prompt_id: "two",
						event: "prompt",
						prompt: "edit package",
						before: "bbb",
					},
					{
						ts: "2026-12-22T13:41:00+02:00",
						prompt_id: "two",
						event: "turn_end",
						before: "bbb",
						after: "ccc",
						changed: ["M package.json"],
					},
				],
			},
		];

		const targets = diffTargets(turns);
		expect(targets.map((item) => item.id)).toEqual(["all", "0", "1"]);
		expect(targets[0]?.before).toBe("aaa");
		expect(targets[0]?.after).toBe("ccc");
	});
});

describe("snapshot diff", () => {
	it("can print the patch between two snapshots", () => {
		const root = mkdtempSync(path.join(tmpdir(), "blackbox-diff-"));
		git(root, ["init"]);
		git(root, ["config", "user.email", "test@example.com"]);
		git(root, ["config", "user.name", "Test"]);
		writeFileSync(path.join(root, "readme.txt"), "one\n");
		git(root, ["add", "readme.txt"]);
		git(root, ["commit", "-m", "init"]);

		const before = snapshot(root, "refs/blackbox/test/before");
		writeFileSync(path.join(root, "readme.txt"), "two\n");
		const after = snapshot(root, "refs/blackbox/test/after");
		expect(before).toBeTruthy();
		expect(after).toBeTruthy();
		if (!before || !after) {
			throw new Error("snapshot hashes were not created");
		}

		const patch = git(root, ["diff", before, after]);
		expect(patch).toContain("-one");
		expect(patch).toContain("+two");
	});

	it("uses the file line count as unified context", () => {
		expect(fileLineCount("one\ntwo\n")).toBe(2);
		expect(fileLineCount("one\ntwo")).toBe(2);
		expect(fileLineCount("")).toBe(0);

		const root = mkdtempSync(path.join(tmpdir(), "blackbox-diff-context-"));
		git(root, ["init"]);
		git(root, ["config", "user.email", "test@example.com"]);
		git(root, ["config", "user.name", "Test"]);

		const lines = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`);
		writeFileSync(path.join(root, "notes.txt"), `${lines.join("\n")}\n`);
		git(root, ["add", "notes.txt"]);
		git(root, ["commit", "-m", "init"]);

		const before = snapshot(root, "refs/blackbox/test/before");
		lines[9] = "changed";
		writeFileSync(path.join(root, "notes.txt"), `${lines.join("\n")}\n`);
		const after = snapshot(root, "refs/blackbox/test/after");
		expect(before).toBeTruthy();
		expect(after).toBeTruthy();
		if (!before || !after) {
			throw new Error("snapshot hashes were not created");
		}

		expect(fileContext(root, before, after, "notes.txt")).toBe(20);
		expect(diffCommand(root, before, after, "notes.txt")).toBe(
			`git diff -U20 ${before.slice(0, 10)} ${after.slice(0, 10)} -- notes.txt`,
		);

		const compact = git(root, ["diff", before, after, "--", "notes.txt"]);
		expect(compact).not.toContain("\n line 1\n");

		const full = git(root, [
			"diff",
			`-U${fileContext(root, before, after, "notes.txt")}`,
			before,
			after,
			"--",
			"notes.txt",
		]);
		expect(full).toContain("\n line 1\n");
		expect(full).toContain("\n line 20");
		expect(full).toContain("-line 10");
		expect(full).toContain("+changed");
	});

	it("uses each changed file's own line count", () => {
		const root = mkdtempSync(path.join(tmpdir(), "blackbox-diff-files-"));
		git(root, ["init"]);
		git(root, ["config", "user.email", "test@example.com"]);
		git(root, ["config", "user.name", "Test"]);

		writeFileSync(path.join(root, "short.txt"), "a\nb\nc\n");
		const lines = Array.from({ length: 12 }, (_, index) => `line ${index + 1}`);
		writeFileSync(path.join(root, "long.txt"), `${lines.join("\n")}\n`);
		git(root, ["add", "short.txt", "long.txt"]);
		git(root, ["commit", "-m", "init"]);

		const before = snapshot(root, "refs/blackbox/test/before");
		writeFileSync(path.join(root, "short.txt"), "a\nb\nchanged\n");
		lines[5] = "changed";
		writeFileSync(path.join(root, "long.txt"), `${lines.join("\n")}\n`);
		const after = snapshot(root, "refs/blackbox/test/after");
		expect(before).toBeTruthy();
		expect(after).toBeTruthy();
		if (!before || !after) {
			throw new Error("snapshot hashes were not created");
		}

		expect(fileContext(root, before, after, "short.txt")).toBe(3);
		expect(fileContext(root, before, after, "long.txt")).toBe(12);
		expect(diffCommands(root, before, after)).toEqual([
			`git diff -U12 ${before.slice(0, 10)} ${after.slice(0, 10)} -- long.txt`,
			`git diff -U3 ${before.slice(0, 10)} ${after.slice(0, 10)} -- short.txt`,
		]);
		expect(listDiffFiles(root, before, after)).toEqual([
			{ status: "M", file: "long.txt" },
			{ status: "M", file: "short.txt" },
		]);
	});
});
