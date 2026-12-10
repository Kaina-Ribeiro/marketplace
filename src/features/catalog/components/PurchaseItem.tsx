// The item being bought, as the purchase screens sum it up (fl-item of Entrar.dc.html): picture, name,
// quality and level, seller.
import { Slot } from '@/lib/ui/Slot'
import { qualityClass, qualityLabel, unbrokenName } from '../domain/card'
import type { ItemPage } from '../server/item-page'

/** One item or kit in the order summary. */
export function PurchaseItem({
  item,
}: {
  item: Pick<ItemPage, 'name' | 'quality' | 'level' | 'sellerName'> & {
    image: { thumb: string } | null
  }
}) {
  return (
    <div className={`fl-item mt-tray ${qualityClass(item.quality)}`}>
      <Slot size="fl-slot" tone="br" src={item.image?.thumb} />
      <div className="fl-itx">
        <p className="fl-iname">{unbrokenName(item.name)}</p>
        <p className="fl-imeta">
          <span className="fl-q">
            <i />
            {qualityLabel(item.quality)}
          </span>
          {item.level === null ? null : <span className="fl-lv">Nv. {item.level}</span>}
        </p>
        <p className="fl-iby">Vendido por {item.sellerName} · Baú Estelar</p>
      </div>
    </div>
  )
}
