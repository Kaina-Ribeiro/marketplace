// Test helper that empties tables between tests. Integration tests only.
import { sql } from 'drizzle-orm'
import { db } from '@/db/client'

/**
 * Empties these tables and every table that points at them, and starts their ids again: what
 * `TRUNCATE … RESTART IDENTITY CASCADE` does, without its cost. TRUNCATE gives each table, index and
 * sequence a new file. Over the whole suite that is tens of thousands, and the first `DROP DATABASE` of any
 * checkout makes Postgres write all of them to disk: over a minute on a slow one.
 *
 * `names` are written in the test helpers, never data.
 */
export async function emptyTables(...names: string[]): Promise<void> {
  await db.execute(
    sql.raw(`
      DO $$
      DECLARE
        emptied oid[];
        one oid;
      BEGIN
        WITH RECURSIVE reached(id) AS (
          SELECT name::regclass::oid FROM unnest('{${names.join()}}'::text[]) AS name
          UNION
          SELECT conrelid FROM pg_constraint JOIN reached ON confrelid = id WHERE contype = 'f'
        )
        SELECT array_agg(id) INTO emptied FROM reached;
        -- Until this statement ends, foreign keys are not checked: the order does not matter.
        PERFORM set_config('session_replication_role', 'replica', true);
        FOREACH one IN ARRAY emptied LOOP
          EXECUTE format('DELETE FROM %s', one::regclass);
        END LOOP;
        PERFORM setval(seqrelid, seqstart, false)
        FROM pg_sequence JOIN pg_depend ON objid = seqrelid AND deptype IN ('a', 'i')
        WHERE refobjid = ANY (emptied);
      END $$`),
  )
}
