import type { ImageSource } from 'expo-image'
import type { PastelNama } from './theme'

/** Operator / penyedia layanan. Dikenali dari nama produk (tabel produk belum punya kolom brand). */
export interface DefOperator {
  id: string
  label: string
  /** Kata/frasa yang menandai operator ini di nama produk (tidak peka huruf besar-kecil) */
  kataKunci: string[]
  /** Logo lokal; kosong = tampil inisial */
  logo?: ImageSource
  warna?: PastelNama
}

/** Pengganti bila nama produk tidak cocok dengan operator mana pun */
export const OPERATOR_LAINNYA: DefOperator = { id: 'lainnya', label: 'Lainnya', kataKunci: [] }

const TELKOMSEL: DefOperator = {
  id: 'telkomsel',
  label: 'Telkomsel',
  kataKunci: ['telkomsel', 'tsel', 'simpati', 'kartu as', 'loop'],
  logo: require('../assets/operator/telkomsel.png'),
}
const BYU: DefOperator = {
  id: 'byu',
  label: 'by.U',
  kataKunci: ['by.u', 'byu', 'by u'],
  logo: require('../assets/operator/byu.png'),
}
const INDOSAT: DefOperator = {
  id: 'indosat',
  label: 'Indosat',
  kataKunci: ['indosat', 'im3', 'ooredoo', 'mentari'],
  logo: require('../assets/operator/indosat.png'),
}
const XL: DefOperator = {
  id: 'xl',
  label: 'XL',
  kataKunci: ['xl', 'xl axiata'],
  logo: require('../assets/operator/xl.png'),
}
const AXIS: DefOperator = {
  id: 'axis',
  label: 'Axis',
  kataKunci: ['axis'],
  logo: require('../assets/operator/axis.png'),
}
const TRI: DefOperator = { id: 'tri', label: 'Tri', kataKunci: ['tri', 'three'], warna: 'sky' }
const SMARTFREN: DefOperator = {
  id: 'smartfren',
  label: 'Smartfren',
  kataKunci: ['smartfren'],
  logo: require('../assets/operator/smartfren.png'),
}

// by.U milik Telkomsel, jadi harus dicek sebelum Telkomsel
const OPERATOR_SELULER = [BYU, TELKOMSEL, INDOSAT, XL, AXIS, TRI, SMARTFREN]

const OPERATOR_PER_KATEGORI: Record<string, DefOperator[]> = {
  pulsa: OPERATOR_SELULER,
  paket_data: OPERATOR_SELULER,
  e_wallet: [
    { id: 'dana', label: 'DANA', kataKunci: ['dana'], logo: require('../assets/operator/dana.png') },
    { id: 'gopay', label: 'GoPay', kataKunci: ['gopay', 'go-pay', 'gojek'], logo: require('../assets/operator/gopay.png') },
    { id: 'ovo', label: 'OVO', kataKunci: ['ovo'], logo: require('../assets/operator/ovo.png') },
    {
      id: 'shopeepay',
      label: 'ShopeePay',
      kataKunci: ['shopeepay', 'shopee pay', 'shopee'],
      logo: require('../assets/operator/shopeepay.png'),
    },
    { id: 'linkaja', label: 'LinkAja', kataKunci: ['linkaja', 'link aja'], logo: require('../assets/operator/linkaja.png') },
  ],
  listrik: [{ id: 'pln', label: 'PLN', kataKunci: ['pln', 'token', 'listrik'], logo: require('../assets/operator/pln.png') }],
  game: [
    { id: 'mlbb', label: 'Mobile Legends', kataKunci: ['mobile legends', 'mlbb'], logo: require('../assets/operator/mlbb.png') },
    { id: 'ff', label: 'Free Fire', kataKunci: ['free fire'], logo: require('../assets/operator/freefire.png') },
    { id: 'pubg', label: 'PUBG Mobile', kataKunci: ['pubg'], logo: require('../assets/operator/pubg.png') },
  ],
}

function cocokKata(teks: string, kata: string): boolean {
  const aman = kata.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z0-9])${aman}($|[^a-z0-9])`).test(teks)
}

/** Daftar operator yang dikenal untuk satu kategori */
export function operatorKategori(kategori: string | null | undefined): DefOperator[] {
  return (kategori && OPERATOR_PER_KATEGORI[kategori]) || []
}

/** Operator dari nama produk, atau undefined bila tidak dikenali */
export function cariOperator(kategori: string | null | undefined, nama: string): DefOperator | undefined {
  const teks = nama.toLowerCase()
  return operatorKategori(kategori).find((op) => op.kataKunci.some((k) => cocokKata(teks, k)))
}

export interface KelompokOperator<T> {
  operator: DefOperator
  item: T[]
}

/**
 * Kelompokkan produk per operator sesuai urutan daftar, "Lainnya" paling akhir.
 * Isi tiap kelompok diurutkan dari harga termurah (harga naik sejalan dengan nominal).
 */
export function kelompokkanPerOperator<T extends { nama: string; harga_jual_biasa: number }>(
  produk: T[],
  kategori: string | null | undefined,
): KelompokOperator<T>[] {
  const peta = new Map<string, KelompokOperator<T>>()
  for (const p of produk) {
    const operator = cariOperator(kategori, p.nama) ?? OPERATOR_LAINNYA
    const kelompok = peta.get(operator.id) ?? { operator, item: [] }
    kelompok.item.push(p)
    peta.set(operator.id, kelompok)
  }
  const urutan = [...operatorKategori(kategori), OPERATOR_LAINNYA]
  return urutan
    .map((op) => peta.get(op.id))
    .filter((k): k is KelompokOperator<T> => k !== undefined)
    .map((k) => ({
      ...k,
      item: [...k.item].sort((a, b) => a.harga_jual_biasa - b.harga_jual_biasa || a.nama.localeCompare(b.nama)),
    }))
}
