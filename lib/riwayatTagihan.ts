// Logika murni riwayat tagihan (tanpa Supabase) supaya mudah diuji

/** Pengingat hanya tampil sampai tanggal ini (patokan umum jatuh tempo) */
export const TANGGAL_JATUH_TEMPO = 20

export interface BayarTagihan {
  kode_produk: string
  nomor_tujuan: string
  status: string
  dibuat_pada: string
  nama_pelanggan: string | null
}

export interface PelangganTagihan {
  /** Unik per produk + ID pelanggan */
  kunci: string
  kode_produk: string
  id_pelanggan: string
  nama: string | null
  /** Dibayar bulan lalu, belum bulan ini, dan masih sebelum jatuh tempo */
  belumBulanIni: boolean
}

const nomorBulan = (d: Date) => d.getFullYear() * 12 + d.getMonth()

/**
 * Satu baris per pelanggan yang pernah berhasil dibayar. Yang belum dibayar bulan ini di depan,
 * sisanya dari yang terakhir dibayar. Pembayaran yang masih diproses dianggap sudah dibayar.
 */
export function susunPelanggan(riwayat: BayarTagihan[], sekarang = new Date()): PelangganTagihan[] {
  const bulanIni = nomorBulan(sekarang)
  const masihSempat = sekarang.getDate() <= TANGGAL_JATUH_TEMPO

  const peta = new Map<string, BayarTagihan[]>()
  const urut = [...riwayat].sort((a, b) => Date.parse(b.dibuat_pada) - Date.parse(a.dibuat_pada))
  for (const r of urut) {
    if (r.status === 'gagal') continue
    const kunci = `${r.kode_produk}|${r.nomor_tujuan}`
    peta.set(kunci, [...(peta.get(kunci) ?? []), r])
  }

  const hasil: PelangganTagihan[] = []
  for (const [kunci, baris] of peta) {
    const berhasil = baris.filter((r) => r.status === 'berhasil')
    if (berhasil.length === 0) continue
    const bulan = (r: BayarTagihan) => nomorBulan(new Date(r.dibuat_pada))
    hasil.push({
      kunci,
      kode_produk: berhasil[0].kode_produk,
      id_pelanggan: berhasil[0].nomor_tujuan,
      nama: berhasil.find((r) => r.nama_pelanggan)?.nama_pelanggan ?? null,
      belumBulanIni:
        masihSempat && berhasil.some((r) => bulan(r) === bulanIni - 1) && !baris.some((r) => bulan(r) === bulanIni),
    })
  }

  return hasil.sort((a, b) => Number(b.belumBulanIni) - Number(a.belumBulanIni))
}
