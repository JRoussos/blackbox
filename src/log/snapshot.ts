import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { git, tryGit } from "../git.js";

export function snapshot(root: string, ref: string): string | null {
	if (tryGit(root, ["rev-parse", "--is-inside-work-tree"]) !== "true") {
		return null;
	}

	const tmp = mkdtempSync(path.join(tmpdir(), "blackbox-"));
	try {
		const index = path.join(tmp, "index");
		const realIndex = path.join(
			root,
			git(root, ["rev-parse", "--git-path", "index"]),
		);
		if (existsSync(realIndex)) {
			copyFileSync(realIndex, index);
		}

		const env = {
			...process.env,
			GIT_INDEX_FILE: index,
			GIT_AUTHOR_NAME: "blackbox",
			GIT_AUTHOR_EMAIL: "blackbox@localhost",
			GIT_COMMITTER_NAME: "blackbox",
			GIT_COMMITTER_EMAIL: "blackbox@localhost",
		};

		git(root, ["add", "-A"], env);
		const tree = git(root, ["write-tree"], env);
		const head = tryGit(root, ["rev-parse", "-q", "--verify", "HEAD"]);
		const parent = head ? ["-p", head] : [];
		const commit = git(
			root,
			["commit-tree", tree, ...parent, "-m", "blackbox snapshot"],
			env,
		);
		git(root, ["update-ref", ref, commit]);
		return commit;
	} catch {
		return null;
	} finally {
		rmSync(tmp, { recursive: true, force: true });
	}
}
