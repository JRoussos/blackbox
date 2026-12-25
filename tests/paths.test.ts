import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { migrateLegacyStore } from "../src/paths.js";

describe("migrateLegacyStore", () => {
	it("moves .agent-log to .blackbox when the new store is missing", () => {
		const root = mkdtempSync(path.join(tmpdir(), "blackbox-migrate-"));
		mkdirSync(path.join(root, ".agent-log"));
		writeFileSync(path.join(root, ".agent-log", "config.json"), "{}\n");

		migrateLegacyStore(root);

		expect(existsSync(path.join(root, ".blackbox", "config.json"))).toBe(true);
		expect(existsSync(path.join(root, ".agent-log"))).toBe(false);
	});

	it("merges a split conversation log into .blackbox", () => {
		const root = mkdtempSync(path.join(tmpdir(), "blackbox-merge-"));
		mkdirSync(path.join(root, ".agent-log"));
		mkdirSync(path.join(root, ".blackbox"));
		writeFileSync(
			path.join(root, ".agent-log", "config.json"),
			'{"agent":"cursor"}\n',
		);
		writeFileSync(
			path.join(root, ".agent-log", "chat.jsonl"),
			'{"event":"prompt"}\n',
		);
		writeFileSync(
			path.join(root, ".blackbox", "chat.jsonl"),
			'{"event":"edit"}\n',
		);

		migrateLegacyStore(root);

		expect(existsSync(path.join(root, ".agent-log"))).toBe(false);
		expect(
			readFileSync(path.join(root, ".blackbox", "config.json"), "utf8"),
		).toBe('{"agent":"cursor"}\n');
		expect(
			readFileSync(path.join(root, ".blackbox", "chat.jsonl"), "utf8"),
		).toBe('{"event":"prompt"}\n{"event":"edit"}\n');
	});
});
