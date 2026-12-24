import { autocomplete, cancel, isCancel, select } from "@clack/prompts";

export type Choice = {
	value: string;
	label: string;
	hint?: string;
};

function cancelled(): never {
	cancel("Cancelled.");
	throw new Error("Cancelled.");
}

export async function choose(
	message: string,
	choices: Choice[],
): Promise<string> {
	if (!choices.length) {
		throw new Error("Nothing to select.");
	}
	if (!process.stdin.isTTY || !process.stdout.isTTY) {
		throw new Error("Interactive selection needs a terminal.");
	}

	const value = await select({
		message,
		options: choices,
		maxItems: Math.max(5, (process.stdout.rows || 24) - 8),
	});
	if (isCancel(value)) {
		cancelled();
	}
	return value;
}

export async function search(
	message: string,
	choices: Choice[],
	placeholder = "Type to filter logs",
): Promise<string> {
	if (!choices.length) {
		throw new Error("Nothing to select.");
	}
	if (!process.stdin.isTTY || !process.stdout.isTTY) {
		throw new Error("Interactive selection needs a terminal.");
	}

	const value = await autocomplete({
		message,
		placeholder,
		options: choices,
		maxItems: Math.max(5, (process.stdout.rows || 24) - 8),
		filter(query, option) {
			const haystack =
				`${option.label ?? ""} ${option.hint ?? ""} ${option.value}`.toLowerCase();
			return haystack.includes(query.trim().toLowerCase());
		},
	});
	if (isCancel(value)) {
		cancelled();
	}
	return value;
}
