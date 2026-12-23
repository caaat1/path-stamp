const countFile = (count) => (count === 1 ? '1 file' : `${count} files`)

export const usage = `Usage: node path-stamp.mjs <command> [path…] [--dry-run] [--full]

  check    report every stamp that is missing, stale or misplaced; change nothing
  add      stamp each chosen file that has no stamp, and refresh the stale ones
  refresh  correct the stamps already there; add none
  remove   take every stamp away, chosen file or not
  preview  print one file as it would be stamped; change nothing

  path       limit the command to these files or folders
  --dry-run  say what would change; change nothing
  --full     list every file, not only the first ones`

export const problem = {
  claimTwice: ({ claim, first, second, source }) =>
    `${source}: "${claim}" is listed under both "${first}" and "${second}"`,
  git: ({ detail }) => `git refused: ${detail}`,
  invalidJson: ({ detail, source }) => `${source} is not valid JSON: ${detail}`,
  invalidPattern: ({ detail, key, source }) =>
    `${source}: "${key}" is not a valid pattern: ${detail}`,
  invalidValue: ({ expected, key, source }) => `${source}: "${key}" must be ${expected}`,
  notRepository: ({ folder }) =>
    `${folder} is not inside a git repository; path-stamp works on tracked files only`,
  previewOne: 'preview takes exactly one tracked file',
  previewUnable: ({ file, reason }) => `${file} can't be stamped: ${reason}`,
  unknownCommand: ({ command }) => `unknown command "${command}"`,
  unknownHead: ({ head, language, source }) =>
    `${source}: language "${language}" names the head "${head}", which is not defined`,
  unknownKey: ({ key, knownList, source }) =>
    `${source}: unknown key "${key}"; known here: ${knownList.join(', ')}`,
  unmerged: 'the repository has unmerged files; finish the merge first',
}

export const expected = {
  filterList: 'a list of glob patterns, at least one for "include"',
  head: 'an object with the patterns "start" and "whole"',
  object: 'an object',
  open: 'the text that opens a comment (only "none" goes without it)',
  path: '"relative" or "absolute"',
  require: 'one of the names in the language\'s own "head"',
  text: 'a text',
  textList: 'a list of texts',
}

export const reason = {
  empty: 'empty',
  generated: 'generated',
  minified: 'minified',
  noPlace: 'no safe place for a comment at its top',
  notText: 'not UTF-8 text',
  signed: 'signed, a change breaks the signature',
  undecided: 'its file type is undecided',
  unwritable: 'its path would break the comment',
}

export const heading = {
  displaced: ({ count }) => `stamps where none belongs, left for you to settle (${countFile(count)})`,
  missing: ({ count }) => `missing (${countFile(count)})`,
  outside: ({ count }) => `stamped, though not chosen (${countFile(count)})`,
  refreshed: ({ count }) => `refreshed (${countFile(count)})`,
  removed: ({ count }) => `removed (${countFile(count)})`,
  skipped: ({ count }) => `skipped (${countFile(count)})`,
  stale: ({ count }) => `stale (${countFile(count)})`,
  stamped: ({ count }) => `stamped (${countFile(count)})`,
  wouldRefresh: ({ count }) => `would refresh (${countFile(count)})`,
  wouldRemove: ({ count }) => `would remove (${countFile(count)})`,
  wouldStamp: ({ count }) => `would stamp (${countFile(count)})`,
}

export const detail = {
  displaced: ({ file, lineList }) => `${file}: line ${lineList.join(', ')}`,
  more: ({ count }) => `… and ${count} more (--full lists them)`,
  said: ({ file, said }) => `${file}  (said ${said})`,
  skipped: ({ file, reasonText }) => `${file}  (${reasonText})`,
}

export const summary = {
  current: ({ count }) => `right already: ${countFile(count)}`,
  notCode: ({ count }) => `not code, left alone: ${countFile(count)}`,
  nothing: 'nothing to do',
  undecided: ({ entryList }) =>
    `undecided file types, ask the user: ${entryList.map(({ count, type }) => `${type} (${count})`).join(', ')}`,
}
