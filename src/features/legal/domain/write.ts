// The buttons over the editor of a legal text (pure): they write the Markdown signs, so the owner learns none.

export type TextFormat = 'title' | 'bold' | 'list'

/** What to write in the place of `from`–`to`, and what stays selected in the text after it, to type over. */
export type TextEdit = { from: number; to: number; insert: string; selected: [number, number] }

const lineSigns = { title: { mark: '## ', word: 'Título' }, list: { mark: '- ', word: 'item' } }

/** What a press does to a text with this selection. */
export function formatText(format: TextFormat, text: string, start: number, end: number): TextEdit {
  return format === 'bold' ? bold(text, start, end) : wholeLines(format, text, start, end)
}

/** A title and a list take whole lines, with the empty line the page needs around them. */
function wholeLines(format: 'title' | 'list', text: string, start: number, end: number): TextEdit {
  const { mark, word } = lineSigns[format]
  // A line selected with its break is only that line.
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end
  const lineStart = start === 0 ? 0 : text.lastIndexOf('\n', start - 1) + 1
  const lineEnd = `${text}\n`.indexOf('\n', last)
  const lines = text.slice(lineStart, lineEnd)
  const isNew = start === end || lines.trim() === ''
  const written = isNew
    ? mark + word
    : lines
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => mark + line.replace(/^\s*(- |#+ )?/, ''))
        .join('\n')

  const above = text.slice(0, isNew && lines.trim() !== '' ? lineEnd : lineStart).trimEnd()
  const below = text.slice(lineEnd).trimStart()
  const goesOn = format === 'list' && /(^|\n)- [^\n]*$/.test(above)
  const before = above === '' ? '' : goesOn ? '\n' : '\n\n'
  const after = below === '' ? '' : format === 'title' || below.startsWith('- ') ? '\n' : '\n\n'
  const first = above.length + before.length
  return {
    from: above.length,
    to: text.length - below.length,
    insert: before + written + after,
    selected: [first + mark.length, first + written.length],
  }
}

/** Bold goes on each line by itself and around words, never around spaces: anything else is not bold. */
function bold(text: string, start: number, end: number): TextEdit {
  const chosen = text.slice(start, end)
  if (chosen.trim() === '') {
    return { from: end, to: end, insert: '**texto**', selected: [end + 2, end + 7] }
  }
  // Pressed again, it is as before.
  if (text.slice(Math.max(0, start - 2), start) === '**' && text.slice(end, end + 2) === '**') {
    return { from: start - 2, to: end + 2, insert: chosen, selected: [start - 2, end - 2] }
  }
  const insert = chosen.replace(
    /^([^\S\n]*(?:- |#+ )?)(\S(?:.*\S)?)([^\S\n]*)$/gm,
    (_, before: string, words: string, after: string) => `${before}**${words}**${after}`,
  )
  return {
    from: start,
    to: end,
    insert,
    selected: [start + insert.indexOf('**') + 2, start + insert.lastIndexOf('**')],
  }
}
