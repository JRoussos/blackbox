import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { turnEventGroups } from "../src/log/show.js";
import { listLogSummaries } from "../src/log/store.js";
import { wrapText } from "../src/term.js";
import type { Turn } from "../src/types.js";

describe("wrapText", () => {
	it("wraps long paths on slashes", () => {
		expect(wrapText("apps/web/src/components/header.tsx", 24)).toEqual([
			"apps/web/src/components/",
			"header.tsx",
		]);
	});
});

describe("listLogSummaries", () => {
	it("lists conversations newest first with a prompt preview", () => {
		const root = mkdtempSync(path.join(tmpdir(), "blackbox-show-"));
		const dir = path.join(root, ".blackbox");
		mkdirSync(dir);
		writeFileSync(
			path.join(dir, "older.jsonl"),
			`${JSON.stringify({
				ts: "2026-12-21T15:10:45+02:00",
				prompt_id: "one",
				event: "prompt",
				prompt: "first conversation",
			})}\n`,
		);
		writeFileSync(
			path.join(dir, "newer.jsonl"),
			`${JSON.stringify({
				ts: "2026-12-24T21:41:14+02:00",
				prompt_id: "two",
				event: "prompt",
				prompt:
					"second conversation with a much longer prompt that should be clipped",
			})}\n`,
		);
		utimesSync(
			path.join(dir, "older.jsonl"),
			new Date("2026-12-21"),
			new Date("2026-12-21"),
		);
		utimesSync(
			path.join(dir, "newer.jsonl"),
			new Date("2026-12-24"),
			new Date("2026-12-24"),
		);

		const summaries = listLogSummaries(root);
		expect(summaries.map((item) => item.id)).toEqual(["newer", "older"]);
		expect(summaries[0]?.prompt.endsWith("...")).toBe(true);
		expect(summaries[1]?.prompt).toBe("first conversation");
	});
});

describe("turnEventGroups", () => {
	it("lists turn events in time order instead of grouping by type", () => {
		const turn: Turn = {
			promptId: "one",
			events: [
				{
					ts: "2026-12-25T22:02:13.321Z",
					prompt_id: "one",
					event: "read",
					file: "src/log/show.ts",
				},
				{
					ts: "2026-12-25T22:02:13.597Z",
					prompt_id: "one",
					event: "edit",
					file: "src/log/show.ts",
				},
				{
					ts: "2026-12-25T22:02:15.048Z",
					prompt_id: "one",
					event: "read",
					file: "src/diff/show.ts",
				},
				{
					ts: "2026-12-25T22:02:47.530Z",
					prompt_id: "one",
					event: "command",
					command: "npm test",
				},
				{
					ts: "2026-12-25T22:02:47.630Z",
					prompt_id: "one",
					event: "failure",
					tool: "Shell",
					reason: "error",
					error: "tests failed",
				},
				{
					ts: "2026-12-25T22:02:49.211Z",
					prompt_id: "one",
					event: "read",
					file: "src/log/show.ts",
				},
			],
		};

		expect(
			turnEventGroups(turn).map((group) => [group.label, group.lines]),
		).toEqual([
			["read", ["src/log/show.ts"]],
			["edited", ["src/log/show.ts"]],
			["read", ["src/diff/show.ts"]],
			["ran", ["npm test"]],
			["failed", ["Shell  error  tests failed"]],
			["read", ["src/log/show.ts"]],
		]);
	});

	it("sorts events by timestamp and keeps consecutive reads together", () => {
		const turn: Turn = {
			promptId: "one",
			events: [
				{
					ts: "2026-12-25T22:27:41.640Z",
					prompt_id: "one",
					event: "read",
					file: "src/setup.ts",
				},
				{
					ts: "2026-12-25T22:27:41.639Z",
					prompt_id: "one",
					event: "read",
					file: "src/log/store.ts",
				},
				{
					ts: "2026-12-25T22:27:30.419Z",
					prompt_id: "one",
					event: "read",
					file: "package.json",
				},
			],
		};

		expect(turnEventGroups(turn)).toEqual([
			{
				label: "read",
				lines: ["package.json", "src/log/store.ts", "src/setup.ts"],
				labelColor: "36",
			},
		]);
	});
});
