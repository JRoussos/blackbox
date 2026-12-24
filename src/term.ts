const RESET = "\x1b[0m";

export function useColor(stream: NodeJS.WriteStream = process.stdout): boolean {
	const forced = process.env.FORCE_COLOR;
	if (forced !== undefined) {
		return forced !== "0" && forced !== "false" && forced !== "False";
	}
	if (process.env.NO_COLOR || process.env.CLICOLOR === "0") {
		return false;
	}
	if (process.env.CLICOLOR_FORCE) {
		return true;
	}
	return Boolean(stream.isTTY);
}

export function paint(
	text: string,
	code: string,
	enabled = useColor(),
): string {
	if (!enabled || !code) {
		return text;
	}
	return `\x1b[${code}m${text}${RESET}`;
}

export function termWidth(): number {
	return Math.max(48, process.stdout.columns || 100);
}

export function wrapText(text: string, width: number): string[] {
	const limit = Math.max(24, width);
	const lines: string[] = [];
	for (const raw of String(text).split("\n")) {
		let rest = raw.replace(/\s+$/u, "");
		if (!rest) {
			lines.push("");
			continue;
		}
		while (rest.length > limit) {
			const window = rest.slice(0, limit);
			const slash = window.lastIndexOf("/");
			const space = window.lastIndexOf(" ");
			let cut = Math.max(slash, space);
			if (cut <= 0) {
				cut = limit;
			} else {
				cut += 1;
			}
			lines.push(rest.slice(0, cut).replace(/\s+$/u, ""));
			rest = rest.slice(cut).replace(/^\s+/u, "");
		}
		if (rest) {
			lines.push(rest);
		}
	}
	return lines.length ? lines : [""];
}

export function clock(ts: string | undefined): string {
	const text = String(ts || "");
	if (!text.includes("T")) {
		return text;
	}
	const [date, rest] = text.split("T");
	return `${date}  ${(rest || "").slice(0, 8)}`;
}

export function write(line = ""): void {
	process.stdout.write(`${line}\n`);
}

export function clearScreen(): void {
	if (!process.stdout.isTTY) {
		return;
	}
	process.stdout.write("\x1b[2J\x1b[3J\x1b[H");
}

export function error(message: string): void {
	process.stderr.write(
		`${paint("error", "31", useColor(process.stderr))}  ${message}\n`,
	);
}

export function warn(message: string): void {
	process.stderr.write(
		`${paint("warn", "33", useColor(process.stderr))}  ${message}\n`,
	);
}
