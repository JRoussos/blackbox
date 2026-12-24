import { execFileSync } from "node:child_process";

export function git(
	root: string,
	args: string[],
	env?: NodeJS.ProcessEnv,
): string {
	return execFileSync("git", args, {
		cwd: root,
		env: env ?? process.env,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	}).trim();
}

export function tryGit(
	root: string,
	args: string[],
	env?: NodeJS.ProcessEnv,
): string | null {
	try {
		return git(root, args, env);
	} catch {
		return null;
	}
}
