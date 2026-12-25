import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	fileHistory,
	hasConversation,
	looksLikeFilePath,
	parseChanged,
	resolveQueryPath,
} from "../src/log/history.js";

function writeLog(root: string, id: string, lines: object[]): void {
	const dir = path.join(root, ".agent-log");
	mkdirSync(dir, { recursive: true });
	writeFileSync(
		path.join(dir, `${id}.jsonl`),
		`${lines.map((line) => JSON.stringify(line)).join("\n")}\n`,
	);
}

describe("parseChanged", () => {
	it("splits git name-status lines", () => {
		expect(parseChanged("M src/cli.ts")).toEqual({
			status: "M",
			file: "src/cli.ts",
		});
		expect(parseChanged("A src/my file.ts")).toEqual({
			status: "A",
			file: "src/my file.ts",
		});
	});
});

describe("fileHistory", () => {
	it("lists prompts that changed a file across conversations", () => {
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-history-"));
		writeLog(root, "older", [
			{
				ts: "2026-12-21T15:10:45+02:00",
				prompt_id: "one",
				event: "prompt",
				prompt: "edit the cli",
			},
			{
				ts: "2026-12-21T15:11:00+02:00",
				prompt_id: "one",
				event: "edit",
				file: "src/cli.ts",
			},
			{
				ts: "2026-12-21T15:12:00+02:00",
				prompt_id: "one",
				event: "turn_end",
				before: "aaa",
				after: "bbb",
				changed: ["M src/cli.ts", "M README.md"],
			},
		]);
		writeLog(root, "newer", [
			{
				ts: "2026-12-24T21:41:14+02:00",
				prompt_id: "two",
				event: "prompt",
				prompt: "format the repo",
			},
			{
				ts: "2026-12-24T21:41:20+02:00",
				prompt_id: "two",
				event: "command",
				command: "npx biome check --write .",
			},
			{
				ts: "2026-12-24T21:42:00+02:00",
				prompt_id: "two",
				event: "turn_end",
				before: "bbb",
				after: "ccc",
				changed: ["M src/cli.ts"],
			},
			{
				ts: "2026-12-24T21:50:00+02:00",
				prompt_id: "three",
				event: "prompt",
				prompt: "unrelated readme edit",
			},
			{
				ts: "2026-12-24T21:51:00+02:00",
				prompt_id: "three",
				event: "turn_end",
				before: "ccc",
				after: "ddd",
				changed: ["M README.md"],
			},
		]);

		const changes = fileHistory(root, "src/cli.ts");
		expect(changes.map((item) => item.prompt)).toEqual([
			"edit the cli",
			"format the repo",
		]);
		expect(changes[0]?.edited).toBe(true);
		expect(changes[0]?.status).toBe("M");
		expect(changes[0]?.before).toBe("aaa");
		expect(changes[1]?.edited).toBe(false);
		expect(changes[1]?.commands).toEqual(["npx biome check --write ."]);
		expect(fileHistory(root, "package.json")).toEqual([]);
	});

	it("finds a deleted file that has no extension", () => {
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-history-docker-"));
		writeLog(root, "gone", [
			{
				ts: "2026-12-22T13:34:58+02:00",
				prompt_id: "one",
				event: "prompt",
				prompt: "remove the dockerfile",
			},
			{
				ts: "2026-12-22T13:36:00+02:00",
				prompt_id: "one",
				event: "turn_end",
				before: "aaa",
				after: "bbb",
				changed: ["D Dockerfile"],
			},
		]);

		const changes = fileHistory(root, "Dockerfile");
		expect(changes).toHaveLength(1);
		expect(changes[0]?.status).toBe("D");
		expect(changes[0]?.prompt).toBe("remove the dockerfile");
	});

	it("ignores an edit when the finished snapshot did not change the file", () => {
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-history-noop-"));
		writeLog(root, "noop", [
			{
				ts: "2026-12-22T13:34:58+02:00",
				prompt_id: "one",
				event: "prompt",
				prompt: "try an edit",
			},
			{
				ts: "2026-12-22T13:35:10+02:00",
				prompt_id: "one",
				event: "edit",
				file: "src/cli.ts",
			},
			{
				ts: "2026-12-22T13:36:00+02:00",
				prompt_id: "one",
				event: "turn_end",
				before: "aaa",
				after: "aaa",
				changed: [],
			},
		]);

		expect(fileHistory(root, "src/cli.ts")).toEqual([]);
	});

	it("falls back to edit events when a snapshot is missing", () => {
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-history-edit-"));
		writeLog(root, "partial", [
			{
				ts: "2026-12-22T13:34:58+02:00",
				prompt_id: "one",
				event: "prompt",
				prompt: "touch the file",
			},
			{
				ts: "2026-12-22T13:35:10+02:00",
				prompt_id: "one",
				event: "edit",
				file: "src/index.ts",
			},
		]);

		const changes = fileHistory(root, "src/index.ts");
		expect(changes).toHaveLength(1);
		expect(changes[0]?.prompt).toBe("touch the file");
		expect(changes[0]?.before).toBeNull();
	});
});

describe("file query routing", () => {
	it("treats existing files and path-shaped arguments as file lookups", () => {
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-history-path-"));
		mkdirSync(path.join(root, ".agent-log"));
		writeFileSync(path.join(root, ".agent-log", "abc.jsonl"), "");
		writeFileSync(path.join(root, "README.md"), "hello\n");

		expect(hasConversation(root, "abc")).toBe(true);
		expect(looksLikeFilePath(root, "abc")).toBe(false);
		expect(looksLikeFilePath(root, "Dockerfile")).toBe(false);
		expect(looksLikeFilePath(root, "README.md")).toBe(true);
		expect(looksLikeFilePath(root, "src/cli.ts")).toBe(true);
		expect(resolveQueryPath(root, path.join(root, "README.md"))).toBe(
			"README.md",
		);
	});
});
