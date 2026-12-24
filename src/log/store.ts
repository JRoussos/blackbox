import {
	appendFileSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	statSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { logDir, safeName } from "../paths.js";
import type { LogEvent, Turn } from "../types.js";

export function ensureLogDir(root: string): string {
	const dir = logDir(root);
	mkdirSync(dir, { recursive: true });
	const ignore = path.join(dir, ".gitignore");
	try {
		readFileSync(ignore);
	} catch {
		writeFileSync(ignore, "*\n!config.json\n!.gitignore\n");
	}
	return dir;
}

export function appendEvent(
	root: string,
	conversationId: string,
	event: LogEvent,
): void {
	const dir = ensureLogDir(root);
	const file = path.join(dir, `${safeName(conversationId)}.jsonl`);
	appendFileSync(file, `${JSON.stringify(event)}\n`, { mode: 0o600 });
}

export function noteError(root: string, error: unknown): void {
	try {
		const dir = ensureLogDir(root);
		const message =
			error instanceof Error ? error.stack || error.message : String(error);
		appendFileSync(
			path.join(dir, "errors.log"),
			`${new Date().toISOString()} ${message}\n`,
		);
	} catch {
		// Logging must never interrupt the agent.
	}
}

export type LogSummary = {
	id: string;
	file: string;
	mtimeMs: number;
	ts: string;
	prompt: string;
	turns: number;
};

export function listLogs(root: string): string[] {
	try {
		return readdirSync(logDir(root))
			.filter((name) => name.endsWith(".jsonl"))
			.map((name) => path.join(logDir(root), name))
			.sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs);
	} catch {
		return [];
	}
}

function previewPrompt(prompt: string | undefined): string {
	const text = String(prompt || "")
		.replace(/\s+/gu, " ")
		.trim();
	if (!text) {
		return "(prompt not logged)";
	}
	return text.length > 64 ? `${text.slice(0, 61)}...` : text;
}

export function listLogSummaries(root: string): LogSummary[] {
	return listLogs(root)
		.map((file) => {
			const turns = readTurns(file);
			const first = turns[0]?.events[0];
			const promptEvent = turns[0]?.events.find(
				(event) => event.event === "prompt",
			);
			return {
				id: path.basename(file, ".jsonl"),
				file,
				mtimeMs: statSync(file).mtimeMs,
				ts: promptEvent?.ts || first?.ts || "",
				prompt: previewPrompt(promptEvent?.prompt),
				turns: turns.length,
			};
		})
		.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

export function readTurns(file: string): Turn[] {
	const turns = new Map<string, LogEvent[]>();
	const text = readFileSync(file, "utf8");
	for (const line of text.split("\n")) {
		if (!line.trim()) {
			continue;
		}
		try {
			const entry = JSON.parse(line) as LogEvent;
			const promptId = entry.prompt_id || "unknown";
			const events = turns.get(promptId) ?? [];
			events.push(entry);
			turns.set(promptId, events);
		} catch {
			// Skip a damaged line.
		}
	}
	return [...turns.entries()].map(([promptId, events]) => ({
		promptId,
		events,
	}));
}
