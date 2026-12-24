import { describe, expect, it } from "vitest";
import { normalizeHook } from "../src/hooks/normalize.js";

describe("normalizeHook", () => {
	it("maps Cursor prompt and stop events", () => {
		const prompt = normalizeHook(
			{
				hook_event_name: "beforeSubmitPrompt",
				conversation_id: "abc",
				generation_id: "turn-1",
				prompt: "hello",
			},
			"/repo",
			"cursor",
		);
		expect(prompt?.event).toBe("prompt");
		expect(prompt?.conversationId).toBe("abc");
		expect(prompt?.promptId).toBe("turn-1");

		const stop = normalizeHook(
			{
				hook_event_name: "stop",
				conversation_id: "abc",
				generation_id: "turn-1",
				status: "completed",
			},
			"/repo",
			"cursor",
		);
		expect(stop?.event).toBe("turn_end");
	});

	it("maps Claude Code prompt, edit, and stop events", () => {
		const prompt = normalizeHook(
			{
				hook_event_name: "UserPromptSubmit",
				session_id: "sess",
				prompt_id: "p1",
				prompt: "edit the file",
			},
			"/repo",
			"claude",
		);
		expect(prompt?.event).toBe("prompt");
		expect(prompt?.conversationId).toBe("sess");

		const edit = normalizeHook(
			{
				hook_event_name: "PostToolUse",
				session_id: "sess",
				prompt_id: "p1",
				tool_name: "Write",
				tool_input: { file_path: "/repo/src/index.ts" },
			},
			"/repo",
			"claude",
		);
		expect(edit?.event).toBe("edit");
		expect(edit?.file).toBe("src/index.ts");
	});
});
