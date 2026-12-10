// The list of the attributes sheet (class `at-rows`): an icon, the label and the value per line.
import type { Attribute } from '../domain/card'
import { LineIcon } from '@/lib/ui/LineIcon'
import { attributeIcon } from './icons'

/** The lines of `attributeRows()`; the quality takes the item's quality colour. */
export function AttributeRows({ rows }: { rows: Attribute[] }) {
  return (
    <dl className="at-rows">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>
            <LineIcon name={attributeIcon(row)} />
            {row.label}
          </dt>
          <dd className={row.label === 'Qualidade' ? 'q' : undefined}>{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}
