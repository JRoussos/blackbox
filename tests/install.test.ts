import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	installClaudeHooks,
	installCursorHooks,
} from "../src/hooks/install.js";

describe("install hooks", () => {
	it("merges Cursor hooks without dropping existing commands", () => {
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-"));
		installCursorHooks(root, "echo existing");
		installCursorHooks(root, "agent-log hook");
		const parsed = JSON.parse(
			readFileSync(path.join(root, ".cursor", "hooks.json"), "utf8"),
		) as {
			hooks: { stop: { command: string }[] };
		};
		expect(parsed.hooks.stop.map((item) => item.command)).toEqual([
			"echo existing",
			"agent-log hook",
		]);
	});

	it("writes Claude Code hooks into project settings", () => {
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-"));
		installClaudeHooks(root, {
			command: "/usr/bin/node",
			args: ["/tool/dist/index.js", "hook"],
		});
		const parsed = JSON.parse(
			readFileSync(path.join(root, ".claude", "settings.json"), "utf8"),
		) as {
			hooks: { UserPromptSubmit: { hooks: { command: string }[] }[] };
		};
		expect(parsed.hooks.UserPromptSubmit[0]?.hooks[0]?.command).toBe(
			"/usr/bin/node",
		);
	});
});
