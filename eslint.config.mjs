// ESLint flat config: the official Next.js rules (Core Web Vitals + TypeScript), then the
// architecture rules of the project (see README.md, "Architecture"), written with core rules only.
//
// Flat config replaces a rule's options when a later block matches the same file, so the
// folder blocks below never overlap and each one lists every pattern that applies to it.
// Convention: inside a feature, import siblings with relative paths; `@/features/<other>/…` is
// for another feature. The rules do not depend on it: each pattern matches the `@/` alias and the
// same import written as a relative path (`../../<other>/…`).
import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

/** One or more `../`, then one or more folder names: a relative path into another folder. */
const upAndInto = '(\\.\\./)+([^/.][^/]*/)+'

/** D3.2: only server-only modules touch the database. Matches `@/db…` and `../db…`. */
const noDatabase = (where) => ({
  regex: '^(@/|(\\.\\./)+)db(/|$)',
  message: `${where} never touches the database. Put the query in features/<feature>/server/ and call it from here.`,
})

/** D3.4: a feature's components are private to it (the app/ routes may still render them). */
const noOtherFeatureComponents = {
  regex: `^(@/features/[^/]+/|${upAndInto})components(/|$)`,
  message:
    "A feature may use another feature only through its domain/ and server/ folders, never its components/. Inside your own feature, import siblings with a relative path ('../components/x').",
}

/**
 * The image storage is reached only through features/media/server/images.ts (saveImage,
 * imageUrl). Matches the alias and relative paths (`../../media/server/storage`); inside the media
 * feature, `./storage` stays allowed.
 */
const noStorage = {
  regex: '(^|/)media/server/storage$',
  message:
    "The image storage is private to features/media. Use saveImage() and imageUrl() from '@/features/media/server/images'.",
}

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.claude/**', '.next/**', 'src/db/migrations/**', 'next-env.d.ts']),

  // Item images are already resized WebP files served by this site (src/app/imagens, task 1.5):
  // next/image would re-encode them a second time, so plain <img> is the intended element.
  { rules: { '@next/next/no-img-element': 'off' } },

  // D3.1: app/ holds thin routes. It may import features/ and lib/, never the database.
  {
    files: ['src/app/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noDatabase('A route in app/'), noStorage] }],
    },
  },

  // D3.2 + D3.4: components render; they never query and never borrow another feature's UI.
  {
    files: ['src/features/*/components/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [noDatabase('A component'), noOtherFeatureComponents, noStorage] },
      ],
    },
  },

  // D3.3: domain/ is pure. It imports only other domain/ folders and lib/.
  {
    files: ['src/features/*/domain/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'next',
              message: 'domain/ is pure TypeScript: no Next.js imports. Move this to server/.',
            },
          ],
          patterns: [
            noDatabase('domain/'),
            {
              regex: '^next/',
              message: 'domain/ is pure TypeScript: no Next.js imports. Move this to server/.',
            },
            {
              // Another feature's (alias or relative) or this feature's own (`../server`).
              regex: `^(@/features/[^/]+/|(\\.\\./)+|${upAndInto})(server|components)(/|$)`,
              message:
                'domain/ imports only other domain/ folders and lib/. Move the caller to server/ or the shared rule to domain/.',
            },
          ],
        },
      ],
    },
  },

  // D3.4: server/ may use another feature's domain/ and server/, never its components/.
  {
    files: ['src/features/*/server/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noOtherFeatureComponents, noStorage] }],
    },
  },

  // D3.5 + D3.2: lib/ is shared and small. It imports no feature and, except for the two
  // infrastructure modules below (and integration tests, which set up rows), never the database.
  {
    files: ['src/lib/**'],
    ignores: ['src/lib/rate-limit.ts', 'src/lib/health.ts', 'src/lib/**/*.int.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(@/|(\\.\\./)+)features(/|$)',
              message:
                'lib/ imports from no feature. If this code is about one subject, move it into that feature.',
            },
            noDatabase('lib/ (other than rate-limit.ts and health.ts)'),
          ],
        },
      ],
    },
  },
  {
    files: ['src/lib/rate-limit.ts', 'src/lib/health.ts', 'src/lib/**/*.int.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(@/|(\\.\\./)+)features(/|$)',
              message:
                'lib/ imports from no feature. If this code is about one subject, move it into that feature.',
            },
          ],
        },
      ],
    },
  },

  // D3.6: only src/lib/env.ts reads process.env, so every variable is validated in one place.
  // Test infrastructure (src/test/) is exempt: it prepares the environment the app then reads.
  {
    files: ['src/**'],
    ignores: ['src/lib/env.ts', 'src/test/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message:
            "Read configuration from `env` in '@/lib/env' (validated at boot), never from process.env.",
        },
      ],
    },
  },
])
