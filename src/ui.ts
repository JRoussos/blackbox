import { intro, note, outro } from "@clack/prompts";
import { error, write } from "./term.js";

export const ascii_title = `

██████╗ ██╗      █████╗  ██████╗██╗  ██╗██████╗  ██████╗ ██╗  ██╗
██╔══██╗██║     ██╔══██╗██╔════╝██║ ██╔╝██╔══██╗██╔═══██╗╚██╗██╔╝
██████╔╝██║     ███████║██║     █████╔╝ ██████╔╝██║   ██║ ╚███╔╝ 
██╔══██╗██║     ██╔══██║██║     ██╔═██╗ ██╔══██╗██║   ██║ ██╔██╗ 
██████╔╝███████╗██║  ██║╚██████╗██║  ██╗██████╔╝╚██████╔╝██╔╝ ██╗
╚═════╝ ╚══════╝╚═╝  ╚═╝ ╚═════╝╚═╝  ╚═╝╚═════╝  ╚═════╝ ╚═╝  ╚═╝
    `

export const ui = {
	error,
	help(lines: string[]): void {
		write(ascii_title);
        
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
