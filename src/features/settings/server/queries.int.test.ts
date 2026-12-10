// Integration tests for getSettings(): it reads the one `settings` row from the real Postgres, and
// answers null (not an error) on a database where the row does not exist yet.
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/client'
import { settings } from '@/db/schema'
import { demoSettings } from '@/features/demo/domain/demo-data'
import { getSettings } from './queries'

beforeEach(async () => {
  await db.delete(settings)
})

describe('getSettings', () => {
  it('returns null while the settings row does not exist (a fresh database)', async () => {
    expect(await getSettings()).toBeNull()
  })

  it('returns the stored values of the row', async () => {
    await db
      .insert(settings)
      .values({ ...demoSettings, whatsappUrl: 'https://wa.me/5521999999999', discordUrl: null })
    const row = await getSettings()
    expect(row).toMatchObject({
      id: 1,
      legalName: 'BAU ESTELAR COMERCIO DIGITAL LTDA',
      legalTaxId: '11.222.333/0001-81',
      legalCity: 'Rio de Janeiro',
      legalEmail: 'equipe@bauestelar.example',
      whatsappUrl: 'https://wa.me/5521999999999',
      discordUrl: null,
      minOrderCents: 500,
      pixExpiryMinutes: 15,
    })
  })
})
