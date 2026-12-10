import 'server-only'

// The one place the weekly sales come from. They are not counted from `orders` yet, so a store shows none; in
// demo mode (`DEMO_MODE=1`, which production refuses to start with, src/lib/env.ts) it shows the
// prototype's numbers (decided on 2026-12-02). The ratings are real reviews: features/reviews/server/queries.ts.
import { demoWeeks } from '@/features/demo/domain/demo-numbers'
import { env } from '@/lib/env'
import type { WeekNumbers } from '../domain/numbers'

/** The last 7 days of an item or kit; null when there is nothing to show. */
export function weekNumbers(slug: string): WeekNumbers | null {
  return env.demoMode && Object.hasOwn(demoWeeks, slug) ? demoWeeks[slug]! : null
}
