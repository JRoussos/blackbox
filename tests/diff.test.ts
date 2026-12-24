import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { diffTargets } from "../src/diff/show.js";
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
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-diff-"));
		git(root, ["init"]);
		git(root, ["config", "user.email", "test@example.com"]);
		git(root, ["config", "user.name", "Test"]);
		writeFileSync(path.join(root, "readme.txt"), "one\n");
		git(root, ["add", "readme.txt"]);
		git(root, ["commit", "-m", "init"]);

		const before = snapshot(root, "refs/agent-log/test/before");
		writeFileSync(path.join(root, "readme.txt"), "two\n");
		const after = snapshot(root, "refs/agent-log/test/after");
		expect(before).toBeTruthy();
		expect(after).toBeTruthy();
		if (!before || !after) {
			throw new Error("snapshot hashes were not created");
		}

		const patch = git(root, ["diff", before, after]);
		expect(patch).toContain("-one");
		expect(patch).toContain("+two");
	});
});
