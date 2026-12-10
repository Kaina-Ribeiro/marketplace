// Footer rules that depend on the store settings (product spec, a product decision; plan, task 5.2): the legal
// line shows only the values the owner filled in, never a placeholder in brackets, and the
// WhatsApp and Discord links appear only when they hold a real web address.

/** The legal values of the `settings` row the footer prints. */
export type LegalValues = {
  legalName: string | null
  legalTaxId: string | null
  legalCity: string | null
  legalEmail: string | null
}

/** A value with its surrounding spaces removed, or null when nothing is left. */
function filled(value: string | null): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

/**
 * The second legal line of the footer, as in the artboards ("[Razão social] · CNPJ [...] ·
 * [Cidade/UF] · [e-mail de contato]"), in parts: only the filled values, and none when none is filled.
 * The page draws the "·" between two parts of the same row, so a row never ends with one.
 */
export function legalParts(values: LegalValues): string[] {
  const taxId = filled(values.legalTaxId)
  return [
    filled(values.legalName),
    taxId ? `CNPJ ${taxId}` : null,
    filled(values.legalCity),
    filled(values.legalEmail),
  ].filter((part): part is string => part !== null)
}

/**
 * A contact link from the settings, kept only when it is an http(s) address. The owner types it
 * in the panel; anything else (empty, "javascript:", a bare domain) is not rendered.
 */
export function safeExternalUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

/** The year of the copyright line, in Brazil's time zone (the store's), not the server's. */
export function copyrightYear(now: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
  }).format(now)
}
