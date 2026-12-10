// `pnpm tokens`: regenerates src/styles/tokens.css from design/tokens.json.
// Run it after copying a new tokens.json from the design system; commit both files together.
import { readFileSync, writeFileSync } from 'node:fs'
import { buildTokensCss, type DesignTokens, tokensCssPath, tokensJsonPath } from './design-tokens'

const tokens = JSON.parse(readFileSync(tokensJsonPath, 'utf8')) as DesignTokens
writeFileSync(tokensCssPath, buildTokensCss(tokens))
console.log(`Wrote ${tokensCssPath}`)
