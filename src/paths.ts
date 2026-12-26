import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export const CONFIG_DIR = ".blackbox";
export const CONFIG_FILE = "config.json";
export const SNAPSHOT_REF_PREFIX = "refs/blackbox";
export const MAX_TEXT = 4000;

export function findProjectRoot(start = process.cwd()): string {
	const envRoot =
		process.env.CURSOR_PROJECT_DIR ||
		process.env.CLAUDE_PROJECT_DIR ||
		process.env.BLACKBOX_ROOT;
	if (envRoot) {
		return path.resolve(envRoot);
	}

	let current = path.resolve(start);
	while (true) {
		if (
			existsSync(path.join(current, ".git")) ||
			existsSync(path.join(current, CONFIG_DIR, CONFIG_FILE))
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
