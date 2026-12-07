import { ProductLanding } from '../../shared/ProductLanding'
import { useB1payLanguage } from './i18n'
import { product } from './product'

export function Layout() {
  const { t } = useB1payLanguage()
  return <ProductLanding product={product} translate={t} />
}
