// What the forms of the panel share: how a typed field is read, and how the sentences of the ones that could
// not be read are kept.

/** What a field stores, or the sentence under it. */
export type Read<Value> = { value: Value } | { error: string }

/** One line of text: no control characters, single spaces. */
export const oneLine = (text: string) => text.replace(/[\p{Cc}\s]+/gu, ' ').trim()

/** A whole number from 0 up, also as "1.000", or null. */
export const wholeNumber = (text: string) =>
  /^(\d{1,9}|\d{1,3}(\.\d{3})+)$/.test(text.trim()) ? Number(text.replaceAll('.', '')) : null

/** Reads the fields one by one and keeps the sentence of each one that could not be read. */
export function fieldReader<Field extends string>() {
  const errors: Partial<Record<Field, string>> = {}
  const read = <Value>(field: Field, result: Read<Value>): Value => {
    if ('value' in result) return result.value
    errors[field] = result.error
    // Never used: with an error, the form gives no values.
    return undefined as Value
  }
  return { errors, read }
}
