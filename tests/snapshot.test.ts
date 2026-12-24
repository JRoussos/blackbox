import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { snapshot } from "../src/log/snapshot.js";

function git(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

describe("snapshot", () => {
	it("records working tree changes without touching the real index", () => {
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-git-"));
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
		const diff = git(root, ["diff", "--name-only", before, after]);
		expect(diff).toBe("readme.txt");
		expect(git(root, ["diff", "--cached", "--name-only"])).toBe("");
	});
});
