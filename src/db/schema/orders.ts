// Table `orders`: one purchase of one item or kit (product spec, "pedidos"). It copies what may change
// later (name, price, image, game server and the pieces whose stock it took), so an old order always
// shows and returns what was really bought. `status` is only written by transitionOrder()
// (src/features/orders/server/transition.ts).
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { timestamps } from './columns'
import { gameServers } from './game-servers'
import { items } from './items'
import { sellers } from './sellers'
import { users } from './users'

/** Where the order is; the moves are in src/features/orders/domain/order-status.ts. */
export const orderStatus = pgEnum('order_status', [
  'awaiting_payment',
  'paid',
  'paid_out_of_stock',
  'shipped',
  'delivered',
  'expired',
  'cancelled',
])

/** Purchases. Money in whole cents; no order is ever deleted. */
export const orders = pgTable(
  'orders',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    /**
     * What people see ("Pedido 1187") and the address uses. Grows one by one from 1001; an insert
     * that fails leaves a gap.
     */
    number: integer()
      .notNull()
      .unique('orders_number_unique')
      .generatedAlwaysAsIdentity({ startWith: 1001 }),
    buyerId: text()
      .notNull()
      .references(() => users.id),
    sellerId: integer()
      .notNull()
      .references(() => sellers.id),
    /** Copied from the item: where the delivery happens. */
    gameServerId: integer()
      .notNull()
      .references(() => gameServers.id),
    itemId: integer()
      .notNull()
      .references(() => items.id),
    itemName: text().notNull(),
    itemPriceCents: integer().notNull(),
    itemImageKey: text(),
    /**
     * The items whose stock this order takes, `quantity` units of each: the item itself, or the
     * kit's pieces on that day. Giving the stock back reads this list, never `kit_pieces`, which may
     * have changed. Postgres cannot point a foreign key from a list; items are never
     * deleted, only deactivated.
     */
    stockItemIds: integer().array().notNull(),
    quantity: integer().notNull(),
    totalCents: integer().notNull(),
    /** The character that receives the item, as typed, without spaces around it. */
    nick: text().notNull(),
    /** When the buyer ticked "Estou ciente que meu personagem é LV 20". */
    level20ConfirmedAt: timestamp({ withTimezone: true }).notNull(),
    /** Which `settings.termsVersion` the buyer accepted, and when. */
    termsVersion: integer().notNull(),
    termsAcceptedAt: timestamp({ withTimezone: true }).notNull(),
    status: orderStatus().notNull().default('awaiting_payment'),
    /** Who charges the Pix, and the charge's id there. Empty until the charge exists. */
    provider: text(),
    providerPaymentId: text(),
    /** The charge as the buyer sees it: the QR Code and the "copia e cola". */
    qrCode: text(),
    copyPasteCode: text(),
    /** When the store stops waiting for the Pix: never empty, or the stock would be held forever. */
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    paidAt: timestamp({ withTimezone: true }),
    shippedAt: timestamp({ withTimezone: true }),
    deliveredAt: timestamp({ withTimezone: true }),
    /**
     * "Já devolvi": when the owner gave the Pix back, by hand, and who said so. Empty in an order
     * cancelled, or paid without stock, means that the refund is still due.
     */
    refundedAt: timestamp({ withTimezone: true }),
    refundedBy: text().references(() => users.id),
    /**
     * Made up by the checkout page each time it is drawn. Together with what was asked for, it tells a
     * form sent twice (one order) from a second purchase (another order).
     */
    checkoutKey: uuid().notNull().defaultRandom(),
    ...timestamps,
  },
  (table) => [
    unique('orders_checkout_unique').on(
      table.buyerId,
      table.checkoutKey,
      table.itemId,
      table.quantity,
      table.nick,
    ),
    // One payment pays one order. Orders without a charge (both columns empty) never collide.
    unique('orders_provider_payment_unique').on(table.provider, table.providerPaymentId),
    // "Minhas compras" and the seller's panel, newest first.
    index('orders_buyer_idx').on(table.buyerId, table.id),
    index('orders_seller_idx').on(table.sellerId, table.id),
    // The routine that runs every minute: Pix past its time, and orders shipped 3 days ago.
    index('orders_to_expire_idx')
      .on(table.expiresAt)
      .where(sql`status = 'awaiting_payment'`),
    index('orders_to_confirm_idx')
      .on(table.shippedAt)
      .where(sql`status = 'shipped'`),
    // The panel: what there is to send, and to give back.
    index('orders_to_send_idx')
      .on(table.paidAt)
      .where(sql`status = 'paid'`),
    index('orders_refund_due_idx')
      .on(table.paidAt)
      .where(sql`status IN ('paid_out_of_stock', 'cancelled') AND refunded_at IS NULL`),
    check('orders_quantity_positive', sql`quantity > 0`),
    check('orders_item_price_cents_positive', sql`item_price_cents > 0`),
    check('orders_total_cents', sql`total_cents = item_price_cents::bigint * quantity`),
    check('orders_nick_trimmed', sql`nick <> '' AND nick !~ '^[[:space:]]|[[:space:]]$'`),
    check(
      'orders_stock_item_ids',
      sql`cardinality(stock_item_ids) > 0 AND array_position(stock_item_ids, NULL) IS NULL`,
    ),
    check(
      'orders_provider_payment_complete',
      sql`(provider IS NULL) = (provider_payment_id IS NULL)`,
    ),
    // Each state has its dates, and no date comes before its step. `cancelled` keeps the ones it had.
    check(
      'orders_paid_at_matches_status',
      sql`(status IN ('awaiting_payment', 'expired')) = (paid_at IS NULL)`,
    ),
    check('orders_paid_has_payment', sql`paid_at IS NULL OR provider_payment_id IS NOT NULL`),
    check(
      'orders_shipped_at_matches_status',
      sql`status = 'cancelled' OR (status IN ('shipped', 'delivered')) = (shipped_at IS NOT NULL)`,
    ),
    check(
      'orders_delivered_at_matches_status',
      sql`(status = 'delivered') = (delivered_at IS NOT NULL)`,
    ),
    check('orders_refunded_complete', sql`(refunded_at IS NULL) = (refunded_by IS NULL)`),
    check('orders_refunded_is_cancelled', sql`refunded_at IS NULL OR status = 'cancelled'`),
  ],
)
