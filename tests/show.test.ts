import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { listLogSummaries } from "../src/log/store.js";
import { wrapText } from "../src/term.js";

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
		const root = mkdtempSync(path.join(tmpdir(), "agent-log-show-"));
		const dir = path.join(root, ".agent-log");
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
