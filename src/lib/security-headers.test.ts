// Unit tests for the HTTP security headers sent with every response (design D6.4 and D6.5).
import { describe, expect, it } from 'vitest'
import { buildSecurityHeaders } from './security-headers'

/** Headers as a name → value map, for readable assertions. */
function headersFor(opts: Parameters<typeof buildSecurityHeaders>[0]): Record<string, string> {
  return Object.fromEntries(buildSecurityHeaders(opts).map(({ key, value }) => [key, value]))
}

describe('buildSecurityHeaders', () => {
  const production = headersFor({ dev: false })

  it('sends the baseline headers in production', () => {
    expect(production['Content-Security-Policy']).toBeDefined()
    expect(production['X-Content-Type-Options']).toBe('nosniff')
    expect(production['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(production['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()')
    expect(production['Strict-Transport-Security']).toBe('max-age=31536000; includeSubDomains')
  })

  it('locks down framing, plugins and <base> without allowing eval', () => {
    const csp = production['Content-Security-Policy']
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).not.toContain('unsafe-eval')
  })

  it('lets a form go only to this site, Discord and Google (where the login buttons lead)', () => {
    expect(production['Content-Security-Policy']).toContain(
      "form-action 'self' https://discord.com https://accounts.google.com",
    )
  })

  it('sends no HSTS from `next dev`, which may run on https at localhost', () => {
    expect(headersFor({ dev: true })['Strict-Transport-Security']).toBeUndefined()
  })

  it('allows eval in development, which React needs for its error overlay', () => {
    expect(headersFor({ dev: true })['Content-Security-Policy']).toContain("'unsafe-eval'")
  })
})
