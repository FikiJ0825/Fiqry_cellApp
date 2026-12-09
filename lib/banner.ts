import { Linking } from 'react-native'
import { supabase } from './supabase'
import type { BannerTampilan } from './uploadBanner'

export interface BannerAktif {
  id: string
  judul: string
  gambar_url: string
  tampilan: BannerTampilan
  tipe_aksi: 'produk' | 'url_eksternal' | 'tagihan' | 'tidak_ada'
  target_aksi: string | null
  urutan: number
}

/** Banner yang aktif dan sedang dalam jadwal tayang, urut sesuai kolom urutan. */
export async function ambilBannerAktif(): Promise<BannerAktif[]> {
  const sekarang = new Date().toISOString()

  const { data, error } = await supabase
    .from('banner_promo')
    .select('id, judul, gambar_url, tampilan, tipe_aksi, target_aksi, urutan')
    .eq('aktif', true)
    .or(`tanggal_mulai.is.null,tanggal_mulai.lte.${sekarang}`)
    .or(`tanggal_berakhir.is.null,tanggal_berakhir.gte.${sekarang}`)
    .order('urutan', { ascending: true })

  if (error) {
    throw new Error(`Gagal memuat banner: ${error.message}`)
  }

  return (data ?? []) as BannerAktif[]
}

/** Layar yang harus dibuka pemanggil setelah banner diketuk */
export type TujuanBanner =
  | { pathname: '/(app)/produk/beli'; params: { kode: string } }
  | { pathname: '/(app)/tagihan'; params: { kode?: string } }

/**
 * Jalankan aksi banner. Mengembalikan layar tujuan (pemanggil yang melakukan navigasi),
 * atau null bila aksi sudah selesai / tidak ada.
 */
export async function jalankanAksiBanner(banner: BannerAktif): Promise<TujuanBanner | null> {
  if (banner.tipe_aksi === 'tagihan') return { pathname: '/(app)/tagihan', params: {} }
  if (!banner.target_aksi) return null

  if (banner.tipe_aksi === 'url_eksternal') {
    if (/^https?:\/\//i.test(banner.target_aksi)) {
      await Linking.openURL(banner.target_aksi)
    }
    return null
  }

  if (banner.tipe_aksi === 'produk') {
    const { data } = await supabase
      .from('produk')
      .select('kode_produk, tipe')
      .eq('id', banner.target_aksi)
      .eq('aktif', true)
      .maybeSingle()
    if (!data) return null
    // Produk tagihan tidak bisa dibeli di layar beli: nominalnya harus dicek dulu
    const params = { kode: data.kode_produk as string }
    return data.tipe === 'tagihan' ? { pathname: '/(app)/tagihan', params } : { pathname: '/(app)/produk/beli', params }
  }

  return null
}
