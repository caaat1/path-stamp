# path-stamp

A Claude Code skill that writes each code file's own path in a comment at
its top, corrects it after a rename or move, and removes it on request:

```ts
// @path-stamp src/user/avatar.ts
```

The script also works without Claude. It needs Node 24 or later and git,
and touches only tracked files:

```sh
node script/path-stamp.mjs check
node script/path-stamp.mjs add --dry-run
node script/path-stamp.mjs refresh
node script/path-stamp.mjs remove
```

`language.json` holds the comment syntax of each language. A project can
extend it, and choose which files take part, in a `.path-stamp.json` at its
root. `SKILL.md` describes both.

Run the tests with `node --test script/*.test.mjs`.
