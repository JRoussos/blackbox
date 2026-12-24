import { intro, note, outro } from "@clack/prompts";
import { error, warn, write } from "./term.js";

export const ui = {
	error,
	warn,
	help(lines: string[]): void {
		write("agent-log");
		write();
		for (const line of lines) {
			write(`  ${line}`);
		}
	},
	ready(lines: string[]): void {
		note(lines.join("\n"), "Agent log is ready");
		outro("Hooks installed.");
	},
	start(title: string): void {
		intro(title);
	},
};
