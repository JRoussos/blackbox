# @a19/agent-log

Agent-agnostic CLI that records coding-agent turns, snapshots the git working tree, and prints those logs in the terminal.

## Setup

From a git repository:

```bash
npx @a19/agent-log
```

On first run the CLI asks which agent you use: Cursor or Claude Code. It then writes project hooks and stores the choice in `.agent-log/config.json`.

You can also run setup explicitly:

```bash
agent-log init
agent-log init --agent cursor
agent-log init --agent claude
```

## Commands

```bash
agent-log                 # first run: setup; later: pick a conversation
agent-log [id]            # open one conversation
agent-log [file]          # show which prompts changed a file
agent-log hook            # hook entrypoint; reads one JSON event from stdin
```

When you open a log, the terminal clears so only that conversation is visible. Each prompt is boxed, and the files, commands, and failures from that turn are listed underneath with indentation. The conversation picker uses `@clack/prompts`, so you can type to filter the list. After a log is shown, choose **View a diff** to print the snapshot patch in the terminal, **Back to conversation list** to open another one, or **Quit**.

Pass a file path to see its recorded change history across conversations. Each matching prompt is shown with whether the file was added, modified, or deleted, and **View a diff** prints the snapshot patch for that file only.

## Logs

Each conversation is stored as `.agent-log/<conversation>.jsonl`. Snapshots are private git refs under `refs/agent-log/`. Your branch and index are left unchanged. Diffs are printed with `git diff` from those snapshots. File history uses the files recorded at the end of each turn, so shell commands and formatters are included along with editor edits.
