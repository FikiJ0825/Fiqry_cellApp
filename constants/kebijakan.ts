// Teks Kebijakan Privasi, Syarat Layanan, dan halaman penghapusan akun.
// Satu sumber untuk layar di aplikasi (components/info/HalamanDokumen.tsx) dan halaman web
// (scripts/buat-halaman-web.mjs -> halaman-web/*.html). Ubah teks di sini, lalu jalankan ulang skrip.
// File ini sengaja tanpa impor supaya bisa dibaca langsung oleh Node.
//
// DRAF: ditulis berdasarkan cara kerja aplikasi saat ini, bukan nasihat hukum. Baca ulang sebelum diterbitkan
// dan perbarui VERSI_KEBIJAKAN bila isinya berubah (pengguna diminta menyetujui ulang).

export const NAMA_LAYANAN = 'AdePulsa'
export const PENGELOLA = 'MAF.logic.id'
export const EMAIL_KONTAK = 'adepulsa10@gmail.com'
export const WA_KONTAK = '6285241909400'
export const WA_KONTAK_TAMPIL = '0852-4190-9400'

/** Naikkan setiap kali Kebijakan Privasi atau Syarat Layanan berubah */
export const VERSI_KEBIJAKAN = '2026-12-09'
export const TANGGAL_BERLAKU = '9 Desember 2026'

export interface BagianDokumen {
  judul: string
  /** Paragraf */
  isi?: string[]
  /** Daftar butir (ditampilkan setelah paragraf) */
  butir?: string[]
}

export interface Dokumen {
  kunci: 'kebijakan-privasi' | 'syarat-layanan' | 'hapus-akun'
  judul: string
  pengantar: string
  bagian: BagianDokumen[]
}

export const KEBIJAKAN_PRIVASI: Dokumen = {
  kunci: 'kebijakan-privasi',
  judul: 'Kebijakan Privasi',
  pengantar: `Kebijakan ini menjelaskan data apa yang dikumpulkan ${NAMA_LAYANAN}, untuk apa, dan hak kamu atas data itu. ${NAMA_LAYANAN} dikelola oleh ${PENGELOLA}. Berlaku sejak ${TANGGAL_BERLAKU}.`,
  bagian: [
    {
      judul: '1. Data yang kami kumpulkan',
      isi: ['Data yang kamu berikan atau yang tercipta saat memakai aplikasi:'],
      butir: [
        'Data akun: nama, nomor WhatsApp, password, PIN transaksi, foto profil (opsional), dan kode referral.',
        'Data transaksi: produk yang dibeli, nomor tujuan atau ID pelanggan, status, nomor seri (SN), waktu, saldo sebelum dan sesudah transaksi, serta riwayat top-up dan penyesuaian saldo.',
        'Hasil cek tagihan: ID pelanggan, nama pelanggan, dan rincian tagihan seperti yang dikirim penyedia (disimpan agar pembayaran bisa dilanjutkan).',
        'Data teknis terbatas: alamat IP saat meminta kode verifikasi, untuk membatasi penyalahgunaan.',
      ],
    },
    {
      judul: '2. Yang tidak kami kumpulkan',
      isi: [
        `${NAMA_LAYANAN} tidak mengakses lokasi, daftar kontak, kamera, atau mikrofon, dan tidak memakai data untuk iklan. Aplikasi hanya membuka galeri bila kamu memilih foto profil, dan hanya foto yang kamu pilih yang diunggah.`,
      ],
    },
    {
      judul: '3. Untuk apa data dipakai',
      butir: [
        'Membuat dan mengamankan akun, termasuk verifikasi nomor lewat kode WhatsApp.',
        'Memproses pesanan, mengembalikan saldo bila transaksi gagal, dan menampilkan riwayat.',
        'Membantu kamu bila ada kendala, dan mencegah penipuan atau penyalahgunaan.',
        'Pembukuan serta penyelesaian sengketa transaksi.',
      ],
    },
    {
      judul: '4. Dengan siapa data dibagikan',
      isi: ['Kami tidak menjual data pribadi. Data dibagikan hanya seperlunya kepada:'],
      butir: [
        'Penyedia produk dan pusat layanan transaksi: produk serta nomor tujuan atau ID pelanggan, supaya pesanan bisa diproses.',
        'WhatsApp: kode verifikasi dikirim lewat WhatsApp ke nomor kamu.',
        'Penyedia infrastruktur (Supabase) tempat database, penyimpanan foto, dan server aplikasi berjalan.',
        'Layanan pembaruan aplikasi (Expo), untuk mengirim perbaikan tanpa harus memasang ulang.',
        'Pihak berwenang, bila diwajibkan oleh hukum.',
      ],
    },
    {
      judul: '5. Keamanan',
      butir: [
        'Semua komunikasi aplikasi dengan server memakai koneksi terenkripsi (HTTPS).',
        'Token masuk disimpan di penyimpanan aman perangkat (Keystore atau Keychain).',
        'Password dikelola layanan autentikasi dan tidak bisa kami baca. PIN transaksi disimpan dalam bentuk acak (hash), bukan angka aslinya, dan terkunci 15 menit setelah salah 5 kali.',
        'Setiap pengguna hanya dapat melihat data miliknya sendiri; hanya pengelola (admin) yang dapat melihat data akun untuk keperluan layanan.',
        'Tidak ada sistem yang sepenuhnya kebal; jaga kerahasiaan password dan PIN kamu.',
      ],
    },
    {
      judul: '6. Foto profil',
      isi: [
        'Foto profil disimpan di penyimpanan yang dapat dibuka oleh siapa pun yang memiliki tautannya. Jangan mengunggah foto yang bersifat rahasia. Foto dihapus saat kamu menghapusnya atau menghapus akun.',
      ],
    },
    {
      judul: '7. Berapa lama data disimpan',
      butir: [
        'Data akun disimpan selama akunmu aktif.',
        'Setelah akun dihapus, nama, nomor WhatsApp, foto, PIN, notifikasi, dan hasil cek tagihan dihapus. Catatan transaksi tetap disimpan tanpa identitasmu untuk pembukuan dan penyelesaian sengketa.',
        'Kode verifikasi berlaku beberapa menit saja dan dihapus berkala.',
      ],
    },
    {
      judul: '8. Hak kamu',
      butir: [
        'Melihat dan mengubah nama, foto, dan nomor WhatsApp di menu Profil.',
        'Menghapus akun lewat Profil > Hapus Akun (syaratnya: saldo Rp0, tidak ada transaksi berjalan, dan bonus referral sudah selesai diklaim).',
        `Meminta penghapusan atau salinan data lewat email ${EMAIL_KONTAK} atau WhatsApp ${WA_KONTAK_TAMPIL}. Kami menanggapi secepatnya dan paling lambat 14 hari.`,
      ],
    },
    {
      judul: '9. Anak di bawah umur',
      isi: [`${NAMA_LAYANAN} tidak ditujukan untuk anak di bawah 18 tahun. Bila kami mengetahui akun milik anak di bawah umur, akun itu dapat kami nonaktifkan.`],
    },
    {
      judul: '10. Perubahan kebijakan',
      isi: ['Bila kebijakan ini berubah, versi baru ditampilkan di aplikasi dan kamu diminta menyetujuinya kembali.'],
    },
    {
      judul: '11. Kontak',
      isi: [`${NAMA_LAYANAN}, dikelola oleh ${PENGELOLA}`, `Email: ${EMAIL_KONTAK}`, `WhatsApp: ${WA_KONTAK_TAMPIL}`],
    },
  ],
}

export const SYARAT_LAYANAN: Dokumen = {
  kunci: 'syarat-layanan',
  judul: 'Syarat Layanan',
  pengantar: `Dengan membuat akun atau memakai ${NAMA_LAYANAN}, kamu menyetujui syarat berikut. ${NAMA_LAYANAN} dikelola oleh ${PENGELOLA}. Berlaku sejak ${TANGGAL_BERLAKU}.`,
  bagian: [
    {
      judul: '1. Tentang layanan',
      isi: [
        `${NAMA_LAYANAN} adalah aplikasi bagi agen untuk membeli produk digital (pulsa, paket data, token listrik, e-wallet, voucher game) dan membayar tagihan. Pesanan diteruskan ke penyedia pihak ketiga, sehingga hasilnya bergantung pada mereka.`,
      ],
    },
    {
      judul: '2. Akun',
      butir: [
        'Gunakan nomor WhatsApp milikmu sendiri dan data yang benar. Nomor diverifikasi dengan kode.',
        'Jaga kerahasiaan password dan PIN. Semua transaksi dengan PIN kamu dianggap dilakukan oleh kamu.',
        'Segera hubungi admin bila akunmu dipakai orang lain.',
      ],
    },
    {
      judul: '3. Saldo dan pembayaran',
      butir: [
        'Saldo diisi lewat top-up QRIS atau dengan bantuan admin, dan hanya dipakai untuk transaksi di aplikasi.',
        'Saldo bukan rekening bank, bukan uang elektronik, dan tidak berbunga.',
        'Pesanan juga bisa dibayar langsung lewat QRIS sesuai nominal yang tampil. Nominal harus persis sama, termasuk kode unik.',
      ],
    },
    {
      judul: '4. Transaksi',
      butir: [
        'Periksa nomor tujuan atau ID pelanggan sebelum membeli. Transaksi yang berhasil tidak dapat dibatalkan, dan kesalahan nomor menjadi tanggung jawab pembeli.',
        'Bila transaksi gagal, saldo dikembalikan otomatis. Transaksi yang menunggu atau diproses bisa memakan waktu karena bergantung pada penyedia; jangan membeli ulang sebelum mengecek Riwayat.',
        'Harga dapat berubah sewaktu-waktu. Harga yang berlaku adalah harga saat transaksi dibuat.',
        'Produk yang sedang gangguan atau dinonaktifkan tidak dapat dibeli.',
      ],
    },
    {
      judul: '5. Pembayaran tagihan',
      butir: [
        'Nominal tagihan diambil dari hasil cek tagihan dan hanya berlaku singkat. Bila kedaluwarsa, lakukan cek ulang.',
        'Total bayar mencakup tagihan, biaya admin penyedia, dan biaya layanan AdePulsa.',
        'Tagihan yang sudah lunas atau ID yang tidak ditemukan akan ditolak oleh penyedia.',
      ],
    },
    {
      judul: '6. Tier dan bonus referral',
      isi: [
        'Syarat naik tier (Master), harga tiap tier, dan bonus referral ditentukan oleh pengelola dan dapat berubah. Bonus yang diperoleh dengan cara tidak wajar, termasuk akun ganda, dapat dibatalkan.',
      ],
    },
    {
      judul: '7. Yang tidak boleh dilakukan',
      butir: [
        'Menyalahgunakan layanan untuk penipuan, pencucian uang, atau kegiatan melanggar hukum.',
        'Mengakali sistem harga, saldo, bonus, atau verifikasi, serta mengganggu server.',
        'Membuat banyak akun untuk mengambil bonus.',
      ],
    },
    {
      judul: '8. Ketersediaan dan tanggung jawab',
      isi: [
        'Kami berusaha menjaga layanan tetap berjalan, tetapi tidak menjamin bebas gangguan karena bergantung pada penyedia dan jaringan. Tanggung jawab kami terbatas pada nilai transaksi yang bersangkutan.',
      ],
    },
    {
      judul: '9. Penonaktifan dan penghapusan akun',
      isi: [
        'Kami dapat menonaktifkan akun yang melanggar syarat ini. Kamu dapat menghapus akun kapan saja lewat Profil > Hapus Akun. Pengolahan data mengikuti Kebijakan Privasi.',
      ],
    },
    {
      judul: '10. Perubahan syarat dan hukum',
      isi: [
        'Syarat ini dapat diperbarui; versi baru ditampilkan di aplikasi. Syarat ini tunduk pada hukum Republik Indonesia.',
      ],
    },
    {
      judul: '11. Kontak',
      isi: [`Email: ${EMAIL_KONTAK}`, `WhatsApp: ${WA_KONTAK_TAMPIL}`],
    },
  ],
}

/** Isi halaman web "Hapus akun" (syarat Google Play: tautan untuk meminta penghapusan akun dan data) */
export const HAPUS_AKUN_WEB: Dokumen = {
  kunci: 'hapus-akun',
  judul: 'Hapus Akun AdePulsa',
  pengantar: `Halaman ini menjelaskan cara menghapus akun ${NAMA_LAYANAN} (dikelola ${PENGELOLA}) beserta data pribadi di dalamnya.`,
  bagian: [
    {
      judul: 'Cara 1: lewat aplikasi (paling cepat)',
      butir: [
        'Buka AdePulsa dan masuk ke akunmu.',
        'Buka tab Profil, pilih Hapus Akun.',
        'Masukkan password, lalu konfirmasi. Akun terhapus saat itu juga.',
      ],
    },
    {
      judul: 'Cara 2: tidak bisa membuka aplikasi',
      isi: [
        `Kirim permintaan ke ${EMAIL_KONTAK}, atau lewat WhatsApp ${WA_KONTAK_TAMPIL}, dengan menyebut nama dan nomor WhatsApp yang terdaftar. Untuk keamanan, kami memverifikasi bahwa permintaan datang dari nomor WhatsApp yang terdaftar. Kami memproses secepatnya dan paling lambat 14 hari.`,
      ],
    },
    {
      judul: 'Syarat penghapusan',
      butir: ['Saldo Rp0.', 'Tidak ada transaksi yang masih berjalan.', 'Bonus referral sudah selesai diklaim.'],
    },
    {
      judul: 'Data yang dihapus',
      butir: [
        'Nama, nomor WhatsApp, dan foto profil.',
        'PIN transaksi, notifikasi, dan hasil cek tagihan.',
        'Kode referral milikmu. Login ke akun itu tidak bisa dilakukan lagi.',
      ],
    },
    {
      judul: 'Data yang tetap disimpan',
      isi: [
        'Catatan transaksi (produk, nomor tujuan, nominal, status, waktu) tetap disimpan tanpa identitasmu, untuk pembukuan dan penyelesaian sengketa. Rincian lengkap ada di Kebijakan Privasi.',
      ],
    },
  ],
}
