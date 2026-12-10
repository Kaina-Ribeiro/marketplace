// Table `settings`: the store values the owner changes without a programmer (the product spec,
// "configuracoes"). Exactly one row (id = 1), read through getSettings(); the seed writes the
// defaults chosen for the demo store. Global for every game server
//.
import { sql } from 'drizzle-orm'
import { check, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { timestamps } from './columns'

/** The single settings row. Legal texts carry a version so an order can keep the one accepted. */
export const settings = pgTable(
  'settings',
  {
    id: integer().primaryKey().default(1),
    minOrderCents: integer().notNull(),
    pixExpiryMinutes: integer().notNull(),
    /** Days after `shipped` until an order becomes `delivered` by itself. */
    autoConfirmDays: integer().notNull(),
    /**
     * In how many minutes a paid order is sent, and when the store is open: every day, São Paulo time.
     * The sentences of a product decision are written from these three numbers
     * (features/settings/domain/store-hours.ts), never stored.
     */
    deliveryMinutes: integer().notNull().default(30),
    opensAtHour: integer().notNull().default(9),
    closesAtHour: integer().notNull().default(23),
    whatsappUrl: text(),
    discordUrl: text(),
    /** Footer data required by law. */
    legalName: text(),
    legalTaxId: text(),
    legalCity: text(),
    legalEmail: text(),
    termsText: text(),
    termsVersion: integer(),
    termsUpdatedAt: timestamp({ withTimezone: true }),
    refundText: text(),
    refundVersion: integer(),
    refundUpdatedAt: timestamp({ withTimezone: true }),
    privacyText: text(),
    privacyVersion: integer(),
    privacyUpdatedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  () => [
    check('settings_single_row', sql`id = 1`),
    check('settings_min_order_cents_not_negative', sql`min_order_cents >= 0`),
    check('settings_pix_expiry_minutes_positive', sql`pix_expiry_minutes > 0`),
    check('settings_auto_confirm_days_positive', sql`auto_confirm_days > 0`),
    check('settings_delivery_minutes_within_a_day', sql`delivery_minutes BETWEEN 1 AND 1440`),
    check(
      'settings_hours_of_one_day',
      sql`opens_at_hour >= 0 AND opens_at_hour < closes_at_hour AND closes_at_hour <= 24`,
    ),
  ],
)
