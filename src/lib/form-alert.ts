// The line over the button of a form that could not be sent.

/** "Confira 2 campos antes de salvar.", or null without any error. */
export function formAlert(errors: object, before: 'pagar' | 'salvar'): string | null {
  const count = Object.keys(errors).length
  if (count === 0) return null
  return `Confira ${count} ${count === 1 ? 'campo' : 'campos'} antes de ${before}.`
}
