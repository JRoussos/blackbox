import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";

export const CONFIG_DIR = ".blackbox";
export const LEGACY_CONFIG_DIR = ".agent-log";
export const CONFIG_FILE = "config.json";
export const SNAPSHOT_REF_PREFIX = "refs/blackbox";
export const MAX_TEXT = 4000;

function mergeJsonl(older: string, newer: string): string {
	const seen = new Set<string>();
	const lines: string[] = [];
	for (const line of `${older}\n${newer}`.split("\n")) {
		if (!line.trim() || seen.has(line)) {
			continue;
		}
		seen.add(line);
		lines.push(line);
	}
	return lines.length ? `${lines.join("\n")}\n` : "";
}

export function migrateLegacyStore(root: string): void {
	const next = path.join(root, CONFIG_DIR);
	const prev = path.join(root, LEGACY_CONFIG_DIR);
	if (!existsSync(prev)) {
		return;
	}
	if (!existsSync(next)) {
		renameSync(prev, next);
		return;
	}

	mkdirSync(next, { recursive: true });
	for (const name of readdirSync(prev)) {
		const from = path.join(prev, name);
		const to = path.join(next, name);
		if (!existsSync(to)) {
			renameSync(from, to);
			continue;
		}
		if (name.endsWith(".jsonl") || name === "errors.log") {
			writeFileSync(
				to,
				mergeJsonl(readFileSync(from, "utf8"), readFileSync(to, "utf8")),
				{ mode: 0o600 },
			);
			unlinkSync(from);
			continue;
		}
		unlinkSync(from);
	}
	if (!readdirSync(prev).length) {
		rmSync(prev, { recursive: true, force: true });
	}
}

export function findProjectRoot(start = process.cwd()): string {
	const envRoot =
		process.env.CURSOR_PROJECT_DIR ||
		process.env.CLAUDE_PROJECT_DIR ||
		process.env.BLACKBOX_ROOT ||
		process.env.AGENT_LOG_ROOT;
	if (envRoot) {
		return path.resolve(envRoot);
	}

	let current = path.resolve(start);
	while (true) {
		if (
			existsSync(path.join(current, ".git")) ||
			existsSync(path.join(current, CONFIG_DIR, CONFIG_FILE)) ||
			existsSync(path.join(current, LEGACY_CONFIG_DIR, CONFIG_FILE))
		) {
			return current;
		}
		const parent = path.dirname(current);
		if (parent === current) {
			return path.resolve(start);
		}
		current = parent;
	}
}

export function configPath(root: string): string {
	return path.join(root, CONFIG_DIR, CONFIG_FILE);
}

export function logDir(root: string): string {
	return path.join(root, CONFIG_DIR);
}

export function isGitRepo(root: string): boolean {
	try {
		const result = execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		});
		return result.trim() === "true";
	} catch {
		return false;
	}
}

export function safeName(value: string | undefined): string {
	return String(value || "unknown").replace(/[^A-Za-z0-9_-]/g, "-");
}

export function clip(value: unknown): string {
	const text = value == null ? "" : String(value);
	return text.length <= MAX_TEXT ? text : `${text.slice(0, MAX_TEXT)} ...[cut]`;
}

export function relativeToRoot(
	root: string,
	filePath: string | undefined,
): string {
	if (!filePath) {
		return "";
	}
	try {
		const relative = path.relative(root, path.resolve(filePath));
		if (!relative.startsWith("..") && !path.isAbsolute(relative)) {
			return relative.split(path.sep).join("/");
		}
	} catch {
		return filePath;
	}
	return filePath;
}
