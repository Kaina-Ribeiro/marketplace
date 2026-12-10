// The buttons "Título", "Negrito" and "Lista" of the editor, as the text ends up and what stays selected.
import { expect, it } from 'vitest'
import { formatText, type TextFormat } from './write'

/** The text with "[" and "]" around what is selected; a "|" is a cursor. */
function press(format: TextFormat, marked: string): string {
  const start = marked.search(/[[|]/)
  const end = marked.includes('[') ? marked.indexOf(']') - 1 : start
  const text = marked.replace(/[[\]|]/g, '')
  const { from, to, insert, selected } = formatText(format, text, start, end)
  const now = text.slice(0, from) + insert + text.slice(to)
  return `${now.slice(0, selected[0])}[${now.slice(...selected)}]${now.slice(selected[1])}`
}

it.each<[string, TextFormat, string, string]>([
  ['makes the line a title', 'title', 'Só por [Pix]', '## [Só por Pix]'],
  ['also one that was a list', 'title', '- [Pix]', '## [Pix]'],
  [
    'with the empty line it needs on each side',
    'title',
    'Um.\n[Pix]\nDois.',
    'Um.\n\n## [Pix]\nDois.',
  ],
  [
    'a new title goes under the line of the cursor',
    'title',
    'Um.|\nDois.',
    'Um.\n\n## [Título]\nDois.',
  ],
  ['and is the first line of an empty text', 'title', '|', '## [Título]'],
  ['makes a list of the lines', 'list', '[Um\nDois]', '- [Um\n- Dois]'],
  ['leaves out the empty ones', 'list', '[Um\n\nDois]', '- [Um\n- Dois]'],
  ['one more item goes on with the list', 'list', '- Um|', '- Um\n- [item]'],
  [
    'a list never sticks to the text around it',
    'list',
    'Oi.\n[Um]\nTchau.',
    'Oi.\n\n- [Um]\n\nTchau.',
  ],
  ['bold goes around what is selected', 'bold', 'Só por [Pix].', 'Só por **[Pix]**.'],
  [
    'without the spaces at its ends, or it would not be bold',
    'bold',
    'Só[ por ]Pix',
    'Só **[por]** Pix',
  ],
  ['and on each line by itself', 'bold', '[- Um\n\nDois]', '- **[Um**\n\n**Dois]**'],
  ['pressed again, it is as before', 'bold', 'Só por **[Pix]**.', 'Só por [Pix].'],
  ['with nothing selected, a word to type over', 'bold', 'Só por |', 'Só por **[texto]**'],
])('%s', (_, format, before, after) => {
  expect(press(format, before)).toBe(after)
})
