// Root layout: the one <html> element of the app, with the font and the theme. What is around a page is of
// its part of the app: the site's header and footer ((site)/layout.tsx) or the panel (painel/layout.tsx).
import type { Metadata } from 'next'
import { Plus_Jakarta_Sans } from 'next/font/google'
import type { ReactNode } from 'react'
import { scrollBootScript } from '@/features/shell/domain/scrolling'
import { pageIndexing } from '@/features/shell/domain/search-engines'
import { themeBootScript } from '@/features/shell/domain/theme'
import { env } from '@/lib/env'
import '@/styles/index.css'

/**
 * Plus Jakarta Sans, the design system's only family, downloaded at build time and served from
 * this site by next/font (so the CSP needs no font origin). tokens.css names this variable first
 * in `--font-sans`.
 */
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-plus-jakarta-sans',
})

/**
 * Default page metadata; a page's own title reads "Pérola de Força nível 4 | Baú Estelar". Relative
 * addresses (a page's `alternates.canonical`) resolve against the site's. Outside production every page is
 * noindex (audit 2026-12-09, E06), read when the server draws a page: the one Docker image is built with
 * APP_ENV=local for staging and production, and nothing `next build` draws is ever served (the cache handler
 * keeps none of it; src/lib/store-cache.ts). No `connection()` here: every route would then be drawn on each
 * visit, the kept ones too.
 */
export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(env.siteUrl),
    title: { default: 'Baú Estelar', template: '%s | Baú Estelar' },
    robots: pageIndexing(env.appEnv),
  }
}

/**
 * Wraps every page. The site is in Brazilian Portuguese, so `lang` is `pt-BR`. It opens light
 * (`data-theme="light"`); the inline script in <head> switches to the visitor's saved theme before
 * the first paint, hence `suppressHydrationWarning` on <html> (the attribute may differ from the
 * server's).
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      data-theme="light"
      className={plusJakartaSans.variable}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <script dangerouslySetInnerHTML={{ __html: scrollBootScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
