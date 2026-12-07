import { supabase } from './supabase'

export interface ProfilSaya {
  id: string
  nama: string | null
  nomor_wa: string | null
  saldo: number
  tier: string | null
  aktif: boolean | null
  foto_url: string | null
}

export async function ambilProfilSaya(): Promise<ProfilSaya> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    throw new Error('Sesi tidak valid, silakan masuk kembali')
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, nama, nomor_wa, saldo, tier, aktif, foto_url')
    .eq('id', user.id)
    .single()

  if (error || !data) {
    throw new Error(`Gagal memuat profil: ${error?.message ?? 'tidak ditemukan'}`)
  }

  return { ...data, saldo: Number(data.saldo ?? 0) } as ProfilSaya
}

/** Harga yang berlaku untuk agen sesuai tier (sama dengan aturan di create-transaction). */
export function hargaUntukTier(
  tier: string | null,
  produk: { harga_jual_biasa: number; harga_jual_master: number },
): number {
  return Number(tier === 'master' ? produk.harga_jual_master : produk.harga_jual_biasa)
}

/**
 * Harga asli yang dicoret saat produk promo; null bila bukan promo
 * (kolom kosong, atau tidak lebih tinggi dari harga jual sehingga tidak ada potongan).
 */
export function hargaNormalUntukTier(
  tier: string | null,
  produk: {
    harga_jual_biasa: number
    harga_jual_master: number
    harga_normal_biasa?: number | null
    harga_normal_master?: number | null
  },
): number | null {
  const normal = tier === 'master' ? produk.harga_normal_master : produk.harga_normal_biasa
  if (normal === null || normal === undefined) return null
  const hargaNormal = Number(normal)
  return hargaNormal > hargaUntukTier(tier, produk) ? hargaNormal : null
}
