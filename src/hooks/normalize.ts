import { clip, relativeToRoot } from "../paths.js";
import type { AgentName } from "../types.js";

export type NormalizedHook = {
	agent: AgentName;
	event: string;
	conversationId: string;
	promptId: string;
	prompt?: string;
	attachments?: string[];
	file?: string;
	command?: string;
	durationMs?: number;
	server?: string;
	tool?: string;
	input?: string;
	target?: string;
	reason?: string;
	error?: string;
	status?: string;
	cwd?: string;
};

function asRecord(value: unknown): Record<string, unknown> {
	return value && typeof value === "object"
		? (value as Record<string, unknown>)
		: {};
}

function toolPath(data: Record<string, unknown>): string {
	const input = asRecord(data.tool_input);
	for (const key of ["file_path", "path", "target_file"]) {
		const value = input[key] ?? data[key];
		if (typeof value === "string" && value) {
			return value;
		}
	}
	return typeof data.file_path === "string" ? data.file_path : "";
}

function detectAgent(data: Record<string, unknown>): AgentName {
	if (typeof data.session_id === "string" && !data.conversation_id) {
		return "claude";
	}
	return "cursor";
}

export function normalizeHook(
	raw: unknown,
	root: string,
	forcedAgent?: AgentName,
): NormalizedHook | null {
	const data = asRecord(raw);
	const eventName = String(data.hook_event_name || "");
	if (!eventName) {
		return null;
	}

	const agent = forcedAgent ?? detectAgent(data);
	const conversationId = String(
		data.conversation_id || data.session_id || "unknown",
	);
	const promptId = String(
		data.generation_id || data.prompt_id || conversationId,
	);
	const cwd = typeof data.cwd === "string" ? data.cwd : root;
	const base = { agent, conversationId, promptId, cwd };

	if (agent === "cursor") {
		return normalizeCursor(data, eventName, root, base);
	}
	return normalizeClaude(data, eventName, root, base);
}

function normalizeCursor(
	data: Record<string, unknown>,
	eventName: string,
	root: string,
	base: Pick<NormalizedHook, "agent" | "conversationId" | "promptId" | "cwd">,
): NormalizedHook | null {
	if (eventName === "beforeSubmitPrompt") {
		const attachments = Array.isArray(data.attachments)
			? data.attachments
					.map((item) =>
						relativeToRoot(root, String(asRecord(item).file_path || "")),
					)
					.filter(Boolean)
			: [];
		return {
			...base,
			event: "prompt",
			prompt: clip(data.prompt),
			attachments,
		};
	}
	if (
		eventName === "beforeReadFile" ||
		(eventName === "preToolUse" && data.tool_name === "Read")
	) {
		return {
			...base,
			event: "read",
			file: relativeToRoot(
				root,
				toolPath(data) || String(data.file_path || ""),
			),
		};
	}
	if (eventName === "afterFileEdit") {
		return {
			...base,
			event: "edit",
			file: relativeToRoot(root, String(data.file_path || toolPath(data))),
		};
	}
	if (eventName === "afterShellExecution") {
		return {
			...base,
			event: "command",
			command: clip(data.command),
			durationMs: typeof data.duration === "number" ? data.duration : undefined,
		};
	}
	if (eventName === "afterMCPExecution") {
		return {
			...base,
			event: "mcp",
			server: String(data.mcp_server_name || ""),
			tool: String(data.tool_name || ""),
			input: clip(data.tool_input),
		};
	}
	if (eventName === "postToolUseFailure") {
		const input = asRecord(data.tool_input);
		const target = String(
			input.command || input.file_path || input.path || data.tool_name || "",
		);
		return {
			...base,
			event: "failure",
			tool: String(data.tool_name || ""),
			target: clip(target),
			reason: String(data.failure_type || ""),
			error: clip(data.error_message),
		};
	}
	if (eventName === "stop") {
		return {
			...base,
			event: "turn_end",
			status: String(data.status || ""),
		};
	}
	return null;
}

function normalizeClaude(
	data: Record<string, unknown>,
	eventName: string,
	root: string,
	base: Pick<NormalizedHook, "agent" | "conversationId" | "promptId" | "cwd">,
): NormalizedHook | null {
	const tool = String(data.tool_name || "");
	const input = asRecord(data.tool_input);

	if (eventName === "UserPromptSubmit") {
		return {
			...base,
			event: "prompt",
			prompt: clip(data.prompt),
			attachments: [],
		};
	}
	if (eventName === "PreToolUse" && tool === "Read") {
		return {
			...base,
			event: "read",
			file: relativeToRoot(root, toolPath(data)),
		};
	}
	if (
		eventName === "PostToolUse" &&
		["Edit", "Write", "MultiEdit", "NotebookEdit"].includes(tool)
	) {
		return {
			...base,
			event: "edit",
			file: relativeToRoot(root, toolPath(data)),
		};
	}
	if (
		eventName === "PostToolUse" &&
		(tool === "Bash" || tool === "PowerShell")
	) {
		return {
			...base,
			event: "command",
			command: clip(input.command),
			durationMs:
				typeof data.duration_ms === "number" ? data.duration_ms : undefined,
		};
	}
	if (
		eventName === "PostToolUse" &&
		(tool.startsWith("mcp__") || data.mcp_server)
	) {
		const server =
			typeof asRecord(data.mcp_server).name === "string"
				? String(asRecord(data.mcp_server).name)
				: tool.split("__")[1] || "";
		return {
			...base,
			event: "mcp",
			server,
			tool,
			input: clip(data.tool_input),
		};
	}
	if (eventName === "PostToolUseFailure") {
		return {
			...base,
			event: "failure",
			tool,
			target: clip(input.command || input.file_path || tool),
			reason: data.is_interrupt ? "interrupt" : "error",
			error: clip(data.error),
		};
	}
	if (eventName === "Stop") {
		return {
			...base,
			event: "turn_end",
			status: "completed",
		};
	}
	return null;
}

export function cursorHookReply(eventName: string): Record<string, unknown> {
	if (eventName === "beforeSubmitPrompt") {
		return { continue: true };
	}
	if (eventName === "beforeReadFile" || eventName === "preToolUse") {
		return { permission: "allow" };
	}
	return {};
}
