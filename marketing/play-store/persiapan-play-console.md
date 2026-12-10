# Bahan Play Console AdePulsa

Draf untuk diisi di Google Play Console. Semua isian berasal dari cara kerja aplikasi per 9 Desember 2026.
Formulir Play Console sering berubah: cocokkan nama opsi dengan yang tampil, dan baca ulang sebelum mengirim.

## 1. Data aplikasi
| Isian | Nilai |
|---|---|
| Nama aplikasi | AdePulsa |
| Nama paket | `com.maf_logictech.AppPulsa` (permanen setelah unggahan pertama) |
| Developer | samakan dengan pengelola di Kebijakan Privasi: MAF.logic.id |
| Email kontak | adepulsa10@gmail.com |
| Kategori | Keuangan (alternatif: Bisnis). Kategori Keuangan memicu formulir fitur keuangan di bawah |
| Usia target | 18+ (bukan untuk anak-anak) |
| Iklan | Tidak ada |
| URL Kebijakan Privasi | https://adepulsa.gorfiqrysport.my.id/kebijakan-privasi (diunggah ke Cloudflare Pages, proyek `adepulsa`) |
| URL hapus akun | https://adepulsa.gorfiqrysport.my.id/hapus-akun |

## 2. Deskripsi toko
**Deskripsi singkat (maks. 80 karakter):**
`Jual pulsa, paket data, token PLN & bayar tagihan. Praktis untuk agen.`

**Deskripsi lengkap:**
```
AdePulsa membantu agen dan pemilik konter menjual pulsa, paket data, token listrik, saldo e-wallet, voucher game, dan membayar tagihan bulanan dalam satu aplikasi.

Fitur utama
• Pulsa, paket data, paket telepon, token PLN, e-wallet, dan voucher game dari berbagai operator
• Bayar tagihan: listrik PLN pascabayar, BPJS, internet, TV kabel, cicilan, gas, dan lainnya
• Harga agen yang jelas, ada harga khusus untuk tier Master
• Top-up saldo otomatis lewat QRIS, bisa juga bayar pesanan langsung dengan QRIS
• Status transaksi langsung berubah di Riwayat, lengkap dengan serial number (SN)
• Saldo kembali otomatis bila transaksi gagal
• Aman: daftar dengan kode verifikasi WhatsApp, transaksi dikunci PIN 6 digit
• Program referral untuk menambah anggota dan bonus

Cara mulai
1. Daftar dengan nomor WhatsApp, masukkan kode verifikasi.
2. Buat PIN transaksi di menu Profil.
3. Top-up saldo, lalu pilih produk dan beli.

Butuh bantuan? Tombol WhatsApp admin tersedia di dalam aplikasi.
```
Cek ulang klaim di atas (jumlah operator, tier Master, referral) sebelum dipublikasikan.

## 3. Formulir Keamanan Data (Data safety)
Aplikasi **mengumpulkan** data berikut. Semua dienkripsi saat dikirim (HTTPS) dan **pengguna bisa meminta penghapusan** (di aplikasi dan lewat web).

| Kategori Play | Jenis data | Wajib/opsional | Tujuan |
|---|---|---|---|
| Info pribadi | Nama | Wajib | Fungsi aplikasi, pengelolaan akun |
| Info pribadi | Nomor telepon (WhatsApp) | Wajib | Fungsi aplikasi, pengelolaan akun, pencegahan penipuan |
| Info pribadi | ID pengguna | Wajib | Fungsi aplikasi, pengelolaan akun |
| Info keuangan | Riwayat pembelian (transaksi, top-up, saldo) | Wajib | Fungsi aplikasi |
| Foto dan video | Foto | Opsional (foto profil) | Fungsi aplikasi |

Tidak dikumpulkan: lokasi, kontak, pesan, riwayat penelusuran, ID perangkat, data kesehatan, audio, file, kalender.
Tidak ada iklan dan tidak ada analitik pihak ketiga yang terpasang.

**Berbagi dengan pihak ketiga:** nomor tujuan dan produk dikirim ke penyedia/pusat layanan transaksi supaya pesanan diproses. Itu pemrosesan atas nama kami untuk menjalankan fitur utama; Google umumnya tidak menghitungnya sebagai "berbagi" bila pihak itu hanya memproses atas nama pengembang. Bila ragu, nyatakan sebagai dibagikan (Info keuangan, tujuan: fungsi aplikasi).
Catatan: pemakaian layanan pembaruan Expo tidak mengirim data pribadi dari aplikasi; periksa ulang bila nanti memasang analitik atau pelaporan crash.

## 4. Formulir fitur keuangan
Aplikasi menjual produk digital dan membayar tagihan atas nama pengguna. Aplikasi **bukan** pinjaman, investasi, kripto, bank, atau dompet elektronik berizin. Pilih opsi yang paling mendekati (pembayaran/pembelian produk digital) dan jangan menandai pinjaman, investasi, atau kripto. Saldo di aplikasi adalah saldo pemakaian, bukan uang elektronik: dinyatakan di Syarat Layanan.

## 5. Akses aplikasi untuk peninjau Google
Aplikasi butuh login, dan pendaftaran memakai kode WhatsApp yang tidak bisa diterima peninjau. Siapkan **akun uji tetap** (nomor WhatsApp + password) dengan saldo kecil dan PIN sudah dibuat, lalu isi di "Akses aplikasi" beserta langkah singkat. Jangan memakai akun admin. Setelah dinilai, ubah password akun uji.

## 6. Syarat rilis akun developer baru
Akun developer pribadi yang dibuat setelah November 2023 umumnya wajib **uji tertutup** (12 penguji aktif selama 14 hari berturut-turut) sebelum bisa merilis ke produksi. Cek status akunmu di Play Console; bila berlaku, kumpulkan penguji sejak awal.

## 7. Daftar cek sebelum unggah
- [ ] `eas build --platform android --profile production` (format AAB)
- [ ] Layar kebijakan, syarat, dan hapus akun sudah dicoba di HP
- [ ] Halaman web sudah tayang dan kedua URL terbuka tanpa login
- [ ] Ikon, 2 tangkapan layar ponsel minimal, dan grafik fitur 1024x500 tersedia
- [ ] Formulir Data Safety, rating konten, target usia, dan fitur keuangan terisi
- [ ] Akun uji peninjau siap
