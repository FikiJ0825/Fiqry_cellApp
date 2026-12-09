import { getKategoriLabel, IoniconName, KategoriProduk, TAMPILAN_KATEGORI } from '../constants/produk'
import type { NamaIkonProduk } from '../components/ui/IkonProduk'
import type { PastelNama } from '../constants/theme'
import { supabase } from './supabase'

export interface ProdukTagihan {
  kode_produk: string
  nama: string
  kategori: string | null
}

export interface JenisTagihan {
  /** Nilai produk.kategori; 'lainnya' bila kosong */
  id: string
  label: string
  ikon: IoniconName | NamaIkonProduk
  warna: PastelNama
  item: ProdukTagihan[]
}

// Label kategori prabayar tidak selalu cocok untuk tagihan (mis. "Token Listrik" untuk PLN pascabayar)
const LABEL_TAGIHAN: Record<string, string> = {
  listrik: 'Listrik PLN',
  pulsa: 'Pascabayar',
  paket_data: 'Pascabayar',
  wifi: 'Internet',
}

// Yang paling sering dibayar didahulukan; kategori lain menyusul
const URUTAN = ['listrik', 'bpjs', 'pdam', 'wifi', 'pulsa', 'paket_data', 'tv_kabel', 'cicilan', 'gas']

export async function ambilProdukTagihan(): Promise<ProdukTagihan[]> {
  const { data, error } = await supabase
    .from('produk')
    .select('kode_produk, nama, kategori')
    .eq('aktif', true)
    .eq('tipe', 'tagihan')
    .order('nama', { ascending: true })
  if (error) throw new Error(`Gagal memuat produk tagihan: ${error.message}`)
  return (data ?? []) as ProdukTagihan[]
}

export function kelompokkanTagihan(daftar: ProdukTagihan[]): JenisTagihan[] {
  const peta = new Map<string, ProdukTagihan[]>()
  for (const p of daftar) {
    const id = p.kategori || 'lainnya'
    peta.set(id, [...(peta.get(id) ?? []), p])
  }

  const posisi = (id: string) => {
    const i = URUTAN.indexOf(id)
    return i === -1 ? URUTAN.length : i
  }

  return [...peta.entries()]
    .sort(([a], [b]) => posisi(a) - posisi(b))
    .map(([id, item]) => {
      const tampilan = TAMPILAN_KATEGORI[id as KategoriProduk]
      return {
        id,
        label: LABEL_TAGIHAN[id] ?? (id === 'lainnya' ? 'Lainnya' : getKategoriLabel(id)),
        ikon: tampilan?.ikon ?? 'receipt-outline',
        warna: tampilan?.warna ?? 'peach',
        item,
      }
    })
}
