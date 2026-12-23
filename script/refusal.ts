class RefusalError extends Error {
  public override readonly name = 'RefusalError'
}

function readErrorField(error: unknown, field: string): string {
  return String(Reflect.get(new Object(error), field))
}

export { RefusalError, readErrorField }
