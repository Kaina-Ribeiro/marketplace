// The theme rules: light unless the visitor chose dark, and the boot script that applies the saved
// choice before the first paint (run here against a fake document and localStorage).
import { describe, expect, it } from 'vitest'
import { THEME_STORAGE_KEY, otherTheme, parseTheme, themeBootScript, themeLabel } from './theme'

/** Runs the boot script with `storage` as window.localStorage; returns the html attributes set. */
function boot(storage: { getItem(key: string): string | null }) {
  const attributes: Record<string, string> = {}
  const document = {
    documentElement: {
      setAttribute: (name: string, value: string) => {
        attributes[name] = value
      },
    },
  }
  new Function('document', 'localStorage', themeBootScript)(document, storage)
  return attributes
}

describe('parseTheme', () => {
  it('is dark only when "dark" was stored', () => {
    expect(parseTheme('dark')).toBe('dark')
    expect(parseTheme('light')).toBe('light')
  })

  it('falls back to light for a missing, unknown or tampered value', () => {
    for (const value of [null, undefined, '', 'DARK', 'blue', '<script>']) {
      expect(parseTheme(value)).toBe('light')
    }
  })
})

describe('otherTheme and themeLabel', () => {
  it('flips the theme', () => {
    expect(otherTheme('light')).toBe('dark')
    expect(otherTheme('dark')).toBe('light')
  })

  it('names what the button will do, in the artboard words', () => {
    expect(themeLabel('light')).toBe('Mudar para o modo escuro')
    expect(themeLabel('dark')).toBe('Mudar para o modo claro')
  })
})

describe('themeBootScript', () => {
  it('applies a saved dark theme to <html>', () => {
    const stored = { [THEME_STORAGE_KEY]: 'dark' } as Record<string, string>
    expect(boot({ getItem: (key) => stored[key] ?? null })).toEqual({ 'data-theme': 'dark' })
  })

  it('leaves the server default (light) alone when nothing or junk is stored', () => {
    expect(boot({ getItem: () => null })).toEqual({})
    expect(boot({ getItem: () => 'blue' })).toEqual({})
  })

  it('never throws when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError')
      },
    }
    expect(() => boot(blocked)).not.toThrow()
    expect(boot(blocked)).toEqual({})
  })
})
