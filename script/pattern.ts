function buildPattern(source: string, flag: string): RegExp {
  /* eslint-disable-next-line security/detect-non-literal-regexp --
     languages are data, so that a new one needs no
     change of code (user, 2026-12-23) */
  return new RegExp(source, `${flag}v`)
}

export { buildPattern }
