import { readConfig } from "../config.js";
import { git, tryGit } from "../git.js";
import { snapshot } from "../log/snapshot.js";
import { appendEvent, noteError } from "../log/store.js";
import {
	findProjectRoot,
	migrateLegacyStore,
	SNAPSHOT_REF_PREFIX,
	safeName,
} from "../paths.js";
import type { LogEvent } from "../types.js";
import { cursorHookReply, normalizeHook } from "./normalize.js";

function now(): string {
	return new Date().toISOString();
}

export async function readStdin(): Promise<string> {
	const chunks: Buffer[] = [];
	for await (const chunk of process.stdin) {
		chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
	}
	return Buffer.concat(chunks)
		.toString("utf8")
		.replace(/^\uFEFF/, "");
}

export function handleHookPayload(rawText: string): {
	agent: "cursor" | "claude";
	reply: Record<string, unknown> | null;
} {
	let parsed: unknown = {};
	try {
		parsed = JSON.parse(rawText || "{}");
	} catch (error) {
		noteError(findProjectRoot(), error);
		return { agent: "cursor", reply: { continue: true, permission: "allow" } };
	}

	const data =
		parsed && typeof parsed === "object"
			? (parsed as Record<string, unknown>)
			: {};
	const cwd = typeof data.cwd === "string" ? data.cwd : process.cwd();
	const root = findProjectRoot(cwd);
	migrateLegacyStore(root);
	const config = readConfig(root);
	const eventName = String(data.hook_event_name || "");

	try {
		const hook = normalizeHook(parsed, root, config?.agent);
		if (hook) {
			const ref = `${SNAPSHOT_REF_PREFIX}/${safeName(hook.conversationId)}/${safeName(hook.promptId)}`;
			const entry: LogEvent = {
				ts: now(),
				prompt_id: hook.promptId,
				event: hook.event,
			};

			if (hook.event === "prompt") {
				entry.prompt = hook.prompt;
				entry.attachments = hook.attachments;
				entry.head = tryGit(root, ["rev-parse", "-q", "--verify", "HEAD"]);
				entry.before = snapshot(root, `${ref}/before`);
			} else if (hook.event === "read" || hook.event === "edit") {
				entry.file = hook.file;
			} else if (hook.event === "command") {
				entry.command = hook.command;
				entry.duration_ms = hook.durationMs;
			} else if (hook.event === "mcp") {
				entry.server = hook.server;
				entry.tool = hook.tool;
				entry.input = hook.input;
			} else if (hook.event === "failure") {
				entry.tool = hook.tool;
				entry.target = hook.target;
				entry.reason = hook.reason;
				entry.error = hook.error;
			} else if (hook.event === "turn_end") {
				const before = tryGit(root, [
					"rev-parse",
					"-q",
					"--verify",
					`${ref}/before`,
				]);
				const after = snapshot(root, `${ref}/after`);
				entry.status = hook.status;
				entry.before = before;
				entry.after = after;
				if (before && after) {
					const diff = git(root, [
						"-c",
						"core.quotepath=false",
						"diff",
						"--name-status",
						"--no-renames",
						before,
						after,
					]);
					entry.changed = diff
						? diff.split("\n").map((line) => line.replace("\t", " "))
						: [];
				} else {
					entry.changed = null;
				}
			}

			appendEvent(root, hook.conversationId, entry);
		}
	} catch (error) {
		noteError(root, error);
	}

	const agent = config?.agent ?? (data.session_id ? "claude" : "cursor");
	if (agent === "claude") {
		return { agent, reply: null };
	}
	return { agent, reply: cursorHookReply(eventName) };
}
