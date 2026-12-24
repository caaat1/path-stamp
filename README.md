# path-stamp

Writes each code file's own path in a comment at its top, corrects it after
a rename or move, and removes it on request:

```ts
// @path-stamp src/user/avatar.ts
```

The path travels with the code: into a review, a search result, a snippet
pasted into a chat or handed to an AI assistant.

## Use

It needs Node 24.15 or later and git. Run it inside a repository:

```sh
npx @fibber/path-stamp check
npx @fibber/path-stamp add --dry-run
npx @fibber/path-stamp add
```

| Command          | What it does                                                  |
| ---------------- | ------------------------------------------------------------- |
| `check`          | Reports missing, stale and misplaced stamps; changes nothing  |
| `add`            | Stamps the files that have no stamp, and refreshes stale ones |
| `refresh`        | Corrects the stamps already there; adds none                  |
| `remove`         | Takes every stamp away                                        |
| `preview <file>` | Prints one file as it would be stamped; changes nothing       |

Name files or folders after a command to limit it to them. `--dry-run` says
what would change, and `--full` lists every file.

Only files tracked by git are touched. Empty, minified, generated and signed
files are skipped. `check` exits with 1 when a stamp needs attention, so it
can guard a build; a refused command exits with 2.

## Keep stamps right on every commit

Install it in the project:

```sh
npm install --save-dev @fibber/path-stamp
```

Then, with [lint-staged](https://github.com/lint-staged/lint-staged), let it
correct the staged files that already carry a stamp:

```json
{
  "lint-staged": {
    "*": "path-stamp refresh"
  }
}
```

## Choose the files

A `.path-stamp.json` in the repository's root says which files take part.
Every part is optional:

```json
{
  "filter": {
    "exclude": ["src/vendor/**"],
    "include": ["src/**"]
  },
  "path": "relative"
}
```

Patterns start at the root: `*.ts` matches there only, `**/*.ts` anywhere.
`"path": "absolute"` writes the full path, which is wrong in every other
clone and shows your folder names.

## Teach it a file type

About a hundred file types are built in, listed in
[`language.json`](language.json). `check` names any type it doesn't know and
leaves those files alone. Describe the type under `language`:

```json
{
  "language": {
    "hash": { "file": [".yml"] },
    "none": { "file": [".dat"] },
    "tex": { "file": [".tex"], "open": "%" }
  }
}
```

Here `.yml` joins the languages that comment with `#`, `.dat` is declared not
to be code, and `tex` is new. Add `close` where a comment needs an end.

Put this in `.path-stamp.json` for one project, or in
`~/.config/path-stamp/language.json` for all of yours. A project's word
overrules yours, and yours the built-in one.

## With Claude Code

The repository is also a [Claude Code](https://claude.com/claude-code) skill:
clone it into `~/.claude/skills/path-stamp`, and Claude settles the filter
and unknown file types with you in a dialogue. [`SKILL.md`](https://github.com/caaat1/path-stamp/blob/main/SKILL.md)
describes it. The clone runs as it is, without a build:

```sh
node script/index.ts check
```

## Develop

`npm run validate` checks types, lint and tests; `npm run build` writes the
package's JavaScript to `dist/`.

## License

Apache-2.0, copyright 2026 Konstantin Golov: see [LICENSE](LICENSE) and
[NOTICE](NOTICE).
