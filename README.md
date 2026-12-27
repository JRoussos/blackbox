# BLACKBOX LOGGER

Record Cursor and Claude Code turns, snapshot the git working tree, and see which prompt changed a file.

BLACKBOX is an agent-agnostic CLI tool. It installs project hooks, writes a log for each conversation, and stores private git snapshots so you can print the files, commands, and diffs from every turn.

## Features

- Logs each coding-agent prompt and the files it read or edited
- Snapshots the working tree before and after a turn without changing your branch or index
- Prints a conversation in the terminal, then lets you open the snapshot diff
- Shows the change history of one file: which prompt changed it, and how

## Requirements

- Node.js 20.12 or later
- Git
- Cursor or Claude Code

## Install

Run it in a git repository without a global install:

```bash
npx @roussos/blackbox
```

Or install the `blackbox` command:

```bash
npm install @roussos/blackbox
blackbox
```

## Setup

On first run the CLI asks which agent you use: Cursor or Claude Code. It then writes project hooks and stores the choice in `.blackbox/config.json`.

You can also run setup explicitly:

```bash
blackbox init
blackbox init --agent cursor
blackbox init --agent claude
```

## Commands

```bash
blackbox                  # first run: setup; later: pick a conversation
blackbox [id]             # open one conversation
blackbox [file]           # show which prompts changed a file
blackbox hook             # hook entrypoint; reads one JSON event from stdin
blackbox --help           # print this command list
blackbox --version        # print the package version
```

When you open a log, the terminal clears so only that conversation is visible. Each prompt is boxed, and the files, commands, and failures from that turn are listed underneath in time order with indentation. The conversation picker uses `@clack/prompts`, so you can type to filter the list. After a log is shown, choose **View a diff**, pick a turn, then pick a file to print that file's snapshot patch. You can also go **Back to conversation list** to open another one, or **Quit**.

Pass a file path to see its recorded change history across conversations. Each matching prompt is shown with whether the file was added, modified, or deleted, and **View a diff** prints the snapshot patch for that file only.

## Logs

Each conversation is stored as `.blackbox/<conversation>.jsonl`. Snapshots are private git refs under `refs/blackbox/`. Your branch and index are left unchanged. Diffs are printed with `git --no-pager diff -U<file line count>` from those snapshots, so the chosen file is shown in full in the terminal scrollback. File history uses the files recorded at the end of each turn, so shell commands and formatters are included along with editor edits.

## License

[MIT](./LICENSE)
