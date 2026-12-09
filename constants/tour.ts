/** Satu langkah tur. `id` harus sama dengan `id` pada <TourTarget id="..."> di layar. */
export interface LangkahTour {
  id: string
  judul: string
  deskripsi: string
}

/** Tur Beranda: urutan mengikuti posisi elemen dari atas ke bawah layar */
export const TUR_BERANDA: LangkahTour[] = [
  {
    id: 'beranda.notifikasi',
    judul: 'Notifikasi',
    deskripsi: 'Pantau status transaksi, promo, dan pengumuman terbaru. Titik merah menandakan ada yang belum dibaca.',
  },
  {
    id: 'beranda.topup',
    judul: 'Top-up Saldo',
    deskripsi: 'Isi saldo kapan saja, termasuk lewat QRIS, supaya siap dipakai membeli produk.',
  },
  {
    id: 'beranda.tagihan',
    judul: 'Bayar Tagihan',
    deskripsi: 'Bayar tagihan bulanan seperti listrik dan BPJS. Jumlahnya dicek dulu sebelum kamu membayar.',
  },
  {
    id: 'beranda.produk',
    judul: 'Beli Produk',
    deskripsi: 'Pilih kategori seperti pulsa, paket data, atau token listrik, lalu masukkan nomor tujuan.',
  },
  {
    id: 'beranda.panduan',
    judul: 'Panduan AdePulsa',
    deskripsi: 'Butuh bantuan? Buka panduan fitur dan tanya jawab kapan saja.',
  },
  {
    id: 'beranda.transaksi',
    judul: 'Transaksi Hari Ini',
    deskripsi: 'Ringkasan transaksimu hari ini: total, yang berhasil, masih diproses, dan yang gagal.',
  },
  {
    id: 'tab.index',
    judul: 'Beranda',
    deskripsi: 'Halaman utama berisi saldo, banner promo, pintasan produk, dan ringkasan transaksi.',
  },
  {
    id: 'tab.produk',
    judul: 'Produk',
    deskripsi: 'Lihat semua kategori produk (pulsa, paket data, token listrik, dan lainnya) lalu beli dari sini.',
  },
  {
    id: 'tab.riwayat',
    judul: 'Riwayat',
    deskripsi: 'Pantau status dan detail semua transaksimu, termasuk yang sedang diproses.',
  },
  {
    id: 'tab.profil',
    judul: 'Profil',
    deskripsi: 'Kelola akun dan pengaturan. Tur ini bisa diulang kapan saja dari menu Profil.',
  },
]
