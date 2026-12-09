import { cariOperator } from '../constants/operator'
import type { JenisTagihan } from '../lib/tagihan'
import IconTile from './ui/IconTile'
import LogoOperator from './ui/LogoOperator'

interface Props {
  jenis: JenisTagihan
  size?: number
}

/** Ikon satu jenis tagihan; PLN memakai logo asli, lainnya ikon pastel kategori */
export default function IkonTagihan({ jenis, size = 44 }: Props) {
  const pln = jenis.id === 'listrik' ? cariOperator('listrik', 'pln') : undefined
  if (pln) return <LogoOperator operator={pln} size={size} />
  return <IconTile ikon={jenis.ikon} warna={jenis.warna} size={size} />
}
