---
name: path-stamp
description: Put a comment holding the file's own path at the top of every code file in a git repository, keep those comments right after renames and moves, and take them away again. Handles each language's comment syntax, a filter for which files take part, and file types it doesn't know yet, settled by asking the user and saved. Use whenever the user wants file paths written into the files themselves (a path comment, path header, file header with its location, "stamp the files"), when such stamps are stale after a move, rename or copy, when they should be checked, refreshed or removed, or when a line with `@path-stamp` turns up in code.
---

# path-stamp: each file says where it lives

A stamp is one comment at the top of a file, followed by a blank line:

```ts
// @path-stamp src/user/avatar.ts

export const avatar = …
```

A script writes, reads and removes stamps; never do it by hand, since a
stamp typed slightly differently is one the script can't find. Where a
house rule forbids comments, a stamp differs in one respect: the script
keeps it right when the file moves. Whether the rule makes room for it is
still the user's decision.

## The commands

Run inside the target repository, with `<skill>` as this file's folder
(Node 24.15 or later, git, nothing to install):

```sh
node <skill>/script/index.ts <command> [path…] [--dry-run] [--full]
```

- `check` reports missing, stale and misplaced stamps and changes nothing.
  It exits 1 when there is something to settle.
- `add` stamps every chosen file that has none, and refreshes stale ones.
- `refresh` corrects the stamps already there and adds none. It is the one
  to run after renames, moves and copies.
- `remove` takes every stamp away, even from files the filter leaves out.
- `preview <file>` prints one file as it would be stamped.

Only files tracked by git are touched, so drafts and ignored files are
safe. A new file takes part once it is staged. Empty, minified, generated,
signed and non-UTF-8 files are skipped with their reason.

## Workflow

1. Run `check`. It changes nothing and shows what a sweep would reach.
2. In a project without `.path-stamp.json`, settle the filter with the user
   (below) before the first `add`. A sweep touches most files of a
   repository, so its reach is theirs to choose.
3. Settle undecided file types (below), if any are reported.
4. Look at `git status`. If the files concerned hold uncommitted work, say
   so: the stamps would mix with it in one diff.
5. Run the command, then the project's own checks (types, lint, tests).
   A stamp is only a comment, but some tools read comments.
6. Report the counts, and anything skipped or displaced.

## Settling the filter

Propose a filter from what `check` lists, with a reason for each part, and
let the user correct it. Usually kept out:

- built output that is committed (`dist/`): the next build drops the stamps;
- code copied elsewhere, such as templates: the copy carries a wrong path;
- fixtures, and files whose exact text or line numbers a test relies on;
- vendored code, which an update would overwrite.

Save the answer as `.path-stamp.json` in the repository's root. Every part
is optional:

```json
{
  "filter": {
    "exclude": ["template/**", "**/*.fixture.ts"],
    "include": ["src/**", "script/**"]
  },
  "path": "relative"
}
```

Patterns start at the root: `*.ts` matches there only, `**/*.ts` anywhere.
A folder's name alone means all it holds.

`"path": "absolute"` writes the full path. Mention what it costs before
choosing it: it is wrong in every other clone, and it publishes the user's
folder names.

## Settling an undecided file type

`language.json`, beside this file, holds the known languages; its `none`
entry lists the types that are not code. `check` names any type in neither.
Don't guess, and don't edit the script. Work it out, then ask:

1. Find out from the language's documentation, or its tools if installed:
   - what opens a comment, and what closes it, if anything must;
   - what has to stay above a comment (a shebang, a front matter block, an
     encoding line);
   - what text would break the comment if a path held it;
   - whether anything reads or ships the comment, or hashes the file.
     Migration tools often store a checksum of each `.sql` file, so a stamp
     on an applied migration can make the next run fail.
2. Ask the user, showing how such a file would begin and any risk found:
   stamp this type everywhere, only in this project, or never?
3. Save the answer, a "never" too, so that it isn't asked again:
   - everywhere: `~/.config/path-stamp/language.json`, the user's own table, in
     the shape of `language.json`; create it if it isn't there. An update
     never touches it, while it would overwrite the skill's `language.json`;
   - this project: the same shape in its `.path-stamp.json`;
   - never: the type goes in the `file` list of `none`, in either file.
4. Run `preview` on a real file of that type, and give the result to the
   language's own checker where there is one. After a change to
   `language.json`, also run `node --test "script/**/*.test.ts"` in `<skill>`.

A type whose comments work like a known language's joins that language:

```json
{ "language": { "hash": { "file": [".yml"] } } }
```

A new language names its parts. `start` recognises a head that must stay
above the stamp; `whole` matches all of it up to the end of its last line.
Both are regular expressions tried at the start of the text:

```json
{
  "head": {
    "frontmatter": {
      "start": "---",
      "whole": "---\\r?\\n[\\s\\S]*?\\n---"
    }
  },
  "language": {
    "astro": {
      "close": "-->",
      "file": [".astro"],
      "forbid": ["--"],
      "head": ["frontmatter"],
      "open": "<!--"
    }
  }
}
```

`file` takes suffixes and whole file names. `forbid` lists what a path may
not hold. `"require": "<head>"` skips files that lack that head. In a
project's file, `file` adds to the skill's list, and every other key
replaces the skill's value.

Run `remove` before dropping a language with a comment syntax of its own:
without its entry, the script no longer recognises its stamps.

## Displaced stamps

A stamp anywhere but its place is reported with its line and left alone,
because the script can't tell what it is. Read the file: something was
probably put above the stamp, or two files were merged. Delete that one
line and the blank line after it, then run `add` on the file. If it is
sample text rather than a stamp, exclude the file.

## Keeping stamps right

Offer a pre-commit step when the user wants stamps to follow renames on
their own. With lint-staged, `refresh` receives the staged files and
corrects only those already stamped. The script lives in the user's skill
folder, so in a shared repository the hook would fail for everyone else;
say so before adding it.
