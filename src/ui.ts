import { intro, note, outro } from "@clack/prompts";
import { error, warn, write } from "./term.js";

export const ui = {
	error,
	warn,
	help(lines: string[]): void {
		write("blackbox");
		write();
		for (const line of lines) {
			write(`  ${line}`);
		}
	},
	ready(lines: string[]): void {
		note(lines.join("\n"), "Blackbox is ready");
		outro("Hooks installed.");
	},
	start(title: string): void {
		intro(title);
	},
};
