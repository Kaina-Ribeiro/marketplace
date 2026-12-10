// On a slow phone the person fills a form in before the page's JavaScript arrives, and React hears nothing of it:
// the field shows the text, the component still has the old value. This tells React again, as if it were typed now.
import { useEffect, type RefObject } from 'react'

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

/** The browser's own `value`: React listens to the one it put over it, and would see no change. */
function setValue(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, value)
}

/** What tells React about the field, or null when nobody touched it. */
function early(field: Field): (() => void) | null {
  if (field instanceof HTMLSelectElement) {
    if ([...field.options].every((option) => option.selected === option.defaultSelected))
      return null
    const chosen = field.selectedIndex
    return () => {
      field.selectedIndex = chosen
      field.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }
  if (field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(field.type)) {
    const { checked } = field
    // A radio that lost its mark says nothing: the one that has it does.
    if (checked === field.defaultChecked || (field.type === 'radio' && !checked)) return null
    return () => {
      field.checked = !checked
      field.click()
    }
  }
  const { value: typed, defaultValue } = field
  if (field.type === 'file' || field.type === 'hidden' || typed === defaultValue) return null
  return () => {
    const { selectionStart, selectionEnd } = field
    field.value = defaultValue
    setValue(field, typed)
    if (document.activeElement === field && selectionStart !== null)
      field.setSelectionRange(selectionStart, selectionEnd)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }
}

/** `box`: the form, or whatever holds the fields. Each change arrives in the fields' own `onChange`. */
export function useTypedEarly(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    // All are read before the first one is told: hearing it, React draws the form and empties the others.
    const tell = [...box.current!.querySelectorAll<Field>('input, textarea, select')]
      .map(early)
      .filter((each) => each !== null)
    // One at a time, and after the effect: a form that keeps its fields in one object has to be drawn between two
    // changes.
    let timer: ReturnType<typeof setTimeout>
    const next = () => {
      tell.shift()?.()
      if (tell.length) timer = setTimeout(next)
    }
    if (tell.length) timer = setTimeout(next)
    return () => clearTimeout(timer)
  }, [box])
}
