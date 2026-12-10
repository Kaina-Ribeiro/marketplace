import { expect, it } from 'vitest'
import { isSameOrigin } from './same-origin'

const request = (headers: Record<string, string>) =>
  new Request('http://internal:3000/api', { method: 'POST', headers })

it.each([
  ["this site's page", { 'sec-fetch-site': 'same-origin' }],
  [
    "this site's page in a browser without Sec-Fetch-Site",
    { origin: 'https://loja.test', host: 'loja.test' },
  ],
  [
    'the same, behind a proxy that rewrites Host',
    { origin: 'https://loja.test', host: 'app:3000', 'x-forwarded-host': 'loja.test' },
  ],
])('accepts %s', (_name, headers) => {
  expect(isSameOrigin(request(headers))).toBe(true)
})

it.each([
  ['another site', { 'sec-fetch-site': 'cross-site', origin: 'https://evil.test' }],
  ['a sibling subdomain', { 'sec-fetch-site': 'same-site' }],
  [
    'another site, whatever Origin says',
    { 'sec-fetch-site': 'cross-site', origin: 'https://loja.test', host: 'loja.test' },
  ],
  ['another origin', { origin: 'https://evil.test', host: 'loja.test' }],
  ['another port', { origin: 'https://loja.test:8443', host: 'loja.test' }],
  ['a page without an origin', { origin: 'null', host: 'loja.test' }],
  ['a request that does not say where it comes from', { host: 'loja.test' }],
])('refuses %s', (_name, headers) => {
  expect(isSameOrigin(request(headers))).toBe(false)
})
