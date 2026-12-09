import type { ImageSource } from 'expo-image'
import type { PastelNama } from './theme'

/** Operator / penyedia layanan. Dikenali dari nama (dan kode) produk karena tabel produk belum punya kolom brand. */
export interface DefOperator {
  id: string
  label: string
  /** Kata/frasa yang menandai operator ini di nama produk (tidak peka huruf besar-kecil) */
  kataKunci: string[]
  /** Awalan kode_produk yang menandai operator ini, untuk produk yang namanya hanya berisi kode (mis. GRABD100) */
  kodeAwalan?: string[]
  /** Logo lokal; kosong = tampil inisial */
  logo?: ImageSource
  warna?: PastelNama
}

/** Jenis layanan dalam satu operator, mis. Pulsa vs Masa Aktif milik Telkomsel */
export interface DefJenis {
  id: string
  label: string
  /** Kosong = jenis bawaan untuk produk yang tidak cocok dengan jenis lain */
  kataKunci: string[]
}

/** Pengganti bila nama produk tidak cocok dengan operator mana pun */
export const OPERATOR_LAINNYA: DefOperator = { id: 'lainnya', label: 'Lainnya', kataKunci: [] }

// Kata kunci memuat ejaan resmi dan salah ketik yang ada di katalog (TEKOMSEL, TREE, SMART FREN, ...)
// supaya logo tetap muncul sebelum nama produk dirapikan.
const TELKOMSEL: DefOperator = {
  id: 'telkomsel',
  label: 'Telkomsel',
  kataKunci: ['telkomsel', 'tekomsel', 'tsel', 'simpati', 'kartu as', 'halo'],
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
  kataKunci: ['axis', 'bronet'],
  logo: require('../assets/operator/axis.png'),
}
const TRI: DefOperator = {
  id: 'tri',
  label: 'Tri',
  kataKunci: ['tri', 'tree', 'three'],
  logo: require('../assets/operator/tri.jpg'),
}
const SMARTFREN: DefOperator = {
  id: 'smartfren',
  label: 'Smartfren',
  kataKunci: ['smartfren', 'smart fren'],
  logo: require('../assets/operator/smartfren.png'),
}

// by.U milik Telkomsel, jadi harus dicek sebelum Telkomsel
const OPERATOR_SELULER = [BYU, TELKOMSEL, INDOSAT, XL, AXIS, TRI, SMARTFREN]

const OPERATOR_PER_KATEGORI: Record<string, DefOperator[]> = {
  pulsa: OPERATOR_SELULER,
  paket_data: OPERATOR_SELULER,
  paket_telpon: OPERATOR_SELULER,
  e_wallet: [
    { id: 'dana', label: 'DANA', kataKunci: ['dana'], logo: require('../assets/operator/dana.png') },
    {
      id: 'gopay',
      label: 'GoPay',
      kataKunci: ['gopay', 'go-pay', 'gojek'],
      kodeAwalan: ['GJK'],
      logo: require('../assets/operator/gopay.png'),
    },
    { id: 'ovo', label: 'OVO', kataKunci: ['ovo'], logo: require('../assets/operator/ovo.png') },
    {
      id: 'shopeepay',
      label: 'ShopeePay',
      kataKunci: ['shopeepay', 'shopee pay', 'shopee'],
      logo: require('../assets/operator/shopeepay.png'),
    },
    { id: 'linkaja', label: 'LinkAja', kataKunci: ['linkaja', 'link aja'], logo: require('../assets/operator/linkaja.png') },
    {
      id: 'grab',
      label: 'Grab',
      kataKunci: ['grab'],
      kodeAwalan: ['GRAB', 'GDR'],
      logo: require('../assets/operator/grab.jpg'),
    },
  ],
  listrik: [{ id: 'pln', label: 'PLN', kataKunci: ['pln', 'token', 'listrik'], logo: require('../assets/operator/pln.png') }],
  game: [
    {
      id: 'mlbb',
      label: 'Mobile Legends',
      kataKunci: ['mobile legend', 'mlbb'],
      kodeAwalan: ['ML'],
      logo: require('../assets/operator/mlbb.png'),
    },
    {
      id: 'ff',
      label: 'Free Fire',
      kataKunci: ['free fire'],
      kodeAwalan: ['GFF', 'FF'],
      logo: require('../assets/operator/freefire.png'),
    },
    { id: 'pubg', label: 'PUBG Mobile', kataKunci: ['pubg'], kodeAwalan: ['PUBG'], logo: require('../assets/operator/pubg.png') },
    { id: 'domino', label: 'Domino Higgs', kataKunci: ['domino', 'higgs', 'higs'], kodeAwalan: ['DOMINO'], warna: 'butter' },
    { id: 'roblox', label: 'Roblox', kataKunci: ['roblox'], kodeAwalan: ['RB'], warna: 'mint' },
  ],
}

// Urutan = urutan tampil. Jenis tanpa kata kunci menampung sisanya.
const JENIS_PER_KATEGORI: Record<string, DefJenis[]> = {
  pulsa: [
    { id: 'pulsa', label: 'Pulsa', kataKunci: [] },
    { id: 'masa_aktif', label: 'Masa Aktif', kataKunci: ['masa aktif'] },
  ],
  paket_data: [
    { id: 'internet', label: 'Internet', kataKunci: ['data', 'internet', 'gb', 'mb', 'kuota'] },
    { id: 'lainnya', label: 'Lainnya', kataKunci: [] },
  ],
  paket_telpon: [
    { id: 'reguler', label: 'Reguler', kataKunci: [] },
    { id: 'zona_luar', label: 'Zona Luar', kataKunci: ['zona luar'] },
  ],
}

/** Kata pendek (<4 huruf) harus berdiri sendiri supaya 'xl'/'tri'/'ovo' tidak cocok di tengah kata lain */
function cocokKata(teks: string, kata: string): boolean {
  if (kata.length >= 4) return teks.includes(kata)
  const aman = kata.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Hanya huruf yang membatasi, supaya '10GB', 'GFF100', dan 'XL10' tetap cocok
  return new RegExp(`(^|[^a-z])${aman}($|[^a-z])`).test(teks)
}

/** Daftar operator yang dikenal untuk satu kategori */
export function operatorKategori(kategori: string | null | undefined): DefOperator[] {
  return (kategori && OPERATOR_PER_KATEGORI[kategori]) || []
}

/** Operator dari nama (dan kode) produk, atau undefined bila tidak dikenali */
export function cariOperator(
  kategori: string | null | undefined,
  nama: string,
  kode?: string | null,
): DefOperator | undefined {
  const teks = nama.toLowerCase()
  const kodeBesar = (kode ?? '').toUpperCase()
  const daftar = operatorKategori(kategori)
  return (
    daftar.find((op) => op.kataKunci.some((k) => cocokKata(teks, k))) ??
    (kodeBesar ? daftar.find((op) => op.kodeAwalan?.some((a) => kodeBesar.startsWith(a))) : undefined)
  )
}

/** Jenis layanan yang tersedia untuk satu kategori (kosong = tidak ada pembagian jenis) */
export function jenisKategori(kategori: string | null | undefined): DefJenis[] {
  return (kategori && JENIS_PER_KATEGORI[kategori]) || []
}

/** Jenis dari nama produk; undefined bila kategorinya tidak punya pembagian jenis */
export function cariJenis(kategori: string | null | undefined, nama: string): DefJenis | undefined {
  const daftar = jenisKategori(kategori)
  if (daftar.length === 0) return undefined
  const teks = nama.toLowerCase()
  return (
    daftar.find((j) => j.kataKunci.length > 0 && j.kataKunci.some((k) => cocokKata(teks, k))) ??
    daftar.find((j) => j.kataKunci.length === 0) ??
    daftar[0]
  )
}

export interface KelompokJenis<T> {
  jenis: DefJenis
  item: T[]
}

export interface KelompokOperator<T> {
  operator: DefOperator
  item: T[]
  /** Jenis yang berisi produk; kosong bila kategori tidak dibagi per jenis */
  jenis: KelompokJenis<T>[]
}

interface ProdukUrut {
  nama: string
  kode_produk?: string
  harga_jual_biasa: number
}

const urutHarga = (a: ProdukUrut, b: ProdukUrut) => a.harga_jual_biasa - b.harga_jual_biasa || a.nama.localeCompare(b.nama)

/**
 * Kelompokkan produk per operator sesuai urutan daftar, "Lainnya" paling akhir, lalu per jenis layanan.
 * Isi tiap kelompok diurutkan dari harga termurah (harga naik sejalan dengan nominal).
 */
export function kelompokkanPerOperator<T extends ProdukUrut>(
  produk: T[],
  kategori: string | null | undefined,
): KelompokOperator<T>[] {
  const peta = new Map<string, { operator: DefOperator; item: T[] }>()
  for (const p of produk) {
    const operator = cariOperator(kategori, p.nama, p.kode_produk) ?? OPERATOR_LAINNYA
    const kelompok = peta.get(operator.id) ?? { operator, item: [] }
    kelompok.item.push(p)
    peta.set(operator.id, kelompok)
  }

  const urutanOperator = [...operatorKategori(kategori), OPERATOR_LAINNYA]
  const urutanJenis = jenisKategori(kategori)

  return urutanOperator
    .map((op) => peta.get(op.id))
    .filter((k): k is { operator: DefOperator; item: T[] } => k !== undefined)
    .map(({ operator, item }) => {
      const urut = [...item].sort(urutHarga)
      const jenis = urutanJenis
        .map((j) => ({ jenis: j, item: urut.filter((p) => cariJenis(kategori, p.nama)?.id === j.id) }))
        .filter((k) => k.item.length > 0)
      return { operator, item: urut, jenis }
    })
}
