type Count = Readonly<{ count: number }>
type SourceKey = Readonly<{ key: string; source: string }>
type TypeCount = Readonly<{ count: number; type: string }>

function describeFileCount(count: number): string {
  if (count === 1) {
    return '1 file'
  }
  return `${String(count)} files`
}

const message = {
  detail: {
    displaced: (
      part: Readonly<{
        file: string
        lineList: readonly number[]
      }>
    ): string => `${part.file}: line ${part.lineList.join(', ')}`,
    more: ({ count }: Count): string =>
      `… and ${String(count)} more (--full lists them)`,
    said: (part: Readonly<{ file: string; said: string }>): string =>
      `${part.file}  (said ${part.said})`,
    skipped: (
      part: Readonly<{
        file: string
        reason: string
      }>
    ): string => `${part.file}  (${part.reason})`,
  },
  expected: {
    filterList: 'a list of glob patterns, at least one for "include"',
    head: 'an object with the patterns "start" and "whole"',
    object: 'an object',
    open: 'the text that opens a comment (only "none" goes without it)',
    path: '"relative" or "absolute"',
    require: 'one of the names in the language\'s own "head"',
    text: 'a text',
    textList: 'a list of texts',
  },
  heading: {
    displaced: ({ count }: Count): string =>
      'stamps where none belongs, left for you to settle ' +
      `(${describeFileCount(count)})`,
    missing: ({ count }: Count): string =>
      `missing (${describeFileCount(count)})`,
    outside: ({ count }: Count): string =>
      `stamped, though not chosen (${describeFileCount(count)})`,
    refreshed: ({ count }: Count): string =>
      `refreshed (${describeFileCount(count)})`,
    removed: ({ count }: Count): string =>
      `removed (${describeFileCount(count)})`,
    skipped: ({ count }: Count): string =>
      `skipped (${describeFileCount(count)})`,
    stale: ({ count }: Count): string => `stale (${describeFileCount(count)})`,
    stamped: ({ count }: Count): string =>
      `stamped (${describeFileCount(count)})`,
    wouldRefresh: ({ count }: Count): string =>
      `would refresh (${describeFileCount(count)})`,
    wouldRemove: ({ count }: Count): string =>
      `would remove (${describeFileCount(count)})`,
    wouldStamp: ({ count }: Count): string =>
      `would stamp (${describeFileCount(count)})`,
  },
  problem: {
    claimTwice: (
      part: Readonly<{
        claim: string
        first: string
        second: string
        source: string
      }>
    ): string =>
      `${part.source}: "${part.claim}" is listed under both ` +
      `"${part.first}" and "${part.second}"`,
    git: (part: Readonly<{ detail: string }>): string =>
      `git refused: ${part.detail}`,
    invalidJson: (
      part: Readonly<{
        detail: string
        source: string
      }>
    ): string => `${part.source} is not valid JSON: ${part.detail}`,
    invalidPattern: (part: Readonly<{ detail: string }> & SourceKey): string =>
      `${part.source}: "${part.key}" is not a valid pattern: ${part.detail}`,
    invalidValue: (part: Readonly<{ expected: string }> & SourceKey): string =>
      `${part.source}: "${part.key}" must be ${part.expected}`,
    notRepository: (part: Readonly<{ folder: string }>): string =>
      `${part.folder} is not inside a git repository; ` +
      'path-stamp works on tracked files only',
    outsideProject: (part: Readonly<{ file: string; root: string }>): string =>
      `"${part.file}" is not a file inside ${part.root}`,
    previewOne: 'preview takes exactly one tracked file',
    previewUnable: (
      part: Readonly<{
        file: string
        reason: string
      }>
    ): string => `${part.file} can't be stamped: ${part.reason}`,
    unknownCommand: (part: Readonly<{ command: string }>): string =>
      `unknown command "${part.command}"`,
    unknownHead: (
      part: Readonly<{
        head: string
        language: string
        source: string
      }>
    ): string =>
      `${part.source}: language "${part.language}" names the head ` +
      `"${part.head}", which is not defined`,
    unknownKey: (
      part: Readonly<{ knownList: readonly string[] }> & SourceKey
    ): string =>
      `${part.source}: unknown key "${part.key}"; ` +
      `known here: ${part.knownList.join(', ')}`,
    unmerged: 'the repository has unmerged files; finish the merge first',
    unreadable: (
      part: Readonly<{
        detail: string
        file: string
      }>
    ): string => `${part.file} can't be read: ${part.detail}`,
  },
  reason: {
    empty: 'empty',
    generated: 'generated',
    minified: 'minified',
    noPlace: 'no safe place for a comment at its top',
    notText: 'not UTF-8 text',
    signed: 'signed, a change breaks the signature',
    undecided: 'its file type is undecided',
    unwritable: 'its path would break the comment',
  },
  summary: {
    current: ({ count }: Count): string =>
      `right already: ${describeFileCount(count)}`,
    notCode: ({ count }: Count): string =>
      `not code, left alone: ${describeFileCount(count)}`,
    nothing: 'nothing to do',
    undecided: (
      part: Readonly<{ entryList: readonly TypeCount[]; source: string }>
    ): string => {
      const shownList = part.entryList.map(
        ({ count, type }) => `${type} (${String(count)})`
      )
      return (
        `undecided file types: ${shownList.join(', ')}\n` +
        `(say in ${part.source} how each writes a comment, ` +
        'or that it is not code)'
      )
    },
  },
  usage: `Usage: path-stamp <command> [path…] [--dry-run] [--full]

  check    report each stamp that is missing, stale or misplaced; change nothing
  add      stamp each chosen file that has no stamp, and refresh the stale ones
  refresh  correct the stamps already there; add none
  remove   take every stamp away, chosen file or not
  preview  print one file as it would be stamped; change nothing

  path       limit the command to these files or folders
  --dry-run  say what would change; change nothing
  --full     list every file, not only the first ones`,
} as const

export { type Count, type TypeCount, message }
