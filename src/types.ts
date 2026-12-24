export type AgentName = "cursor" | "claude";

export type Config = {
	agent: AgentName;
};

export type LogEvent = {
	ts: string;
	prompt_id: string;
	event: string;
	prompt?: string;
	attachments?: string[];
	head?: string | null;
	before?: string | null;
	after?: string | null;
	changed?: string[] | null;
	file?: string;
	command?: string;
	duration_ms?: number;
	server?: string;
	tool?: string;
	input?: string;
	target?: string;
	reason?: string;
	error?: string;
	status?: string;
};

export type Turn = {
	promptId: string;
	events: LogEvent[];
};
