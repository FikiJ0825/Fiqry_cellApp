# Konfirmasi QRIS otomatis lewat HP DANA Bisnis (MacroDroid)

Alurnya begini: pelanggan membayar QRIS dengan total yang memuat kode unik, lalu DANA Bisnis di HP Android menampilkan notifikasi "Rp20.073 diterima DANA Bisnis". MacroDroid meneruskan notifikasi itu ke Edge Function `terima-notifikasi-bayar`. Server lalu mencocokkan nominalnya dengan pesanan atau top up yang sedang menunggu. Jika cocok, saldo ditambahkan atau pesanan langsung dikirim.

Jika ada yang tidak cocok, tidak terjadi apa-apa. Admin tetap bisa mengonfirmasi manual dari Admin > Transaksi. Semua kiriman tercatat di tabel `notifikasi_bayar` dengan hasil `cocok`, `tidak_cocok` atau `ditolak`, beserta catatan alasannya.

## 1. Server (sekali saja, dari komputer)

1. Buat kata rahasia acak minimal 24 karakter, lalu simpan sebagai secret:
   ```powershell
   npx supabase secrets set NOTIF_BAYAR_SECRET=<kata-rahasia-panjang>
   ```
2. Simpan juga nama package aplikasi DANA Bisnis. Cara melihatnya ada di langkah 2.2 di bawah.
   ```powershell
   npx supabase secrets set NOTIF_BAYAR_PACKAGE=<package-dana-bisnis>
   ```
3. Deploy fungsinya tanpa cek JWT, karena MacroDroid tidak login ke Supabase:
   ```powershell
   npm run supabase:functions:deploy:terima-notifikasi-bayar
   ```

## 2. HP Android (yang ada DANA Bisnis)

1. Pasang **MacroDroid** dari Play Store dan buat **makro baru**.
2. **Pemicu:** pilih *Notifikasi > Notifikasi Diterima*.
   - Pilih aplikasi **DANA Bisnis saja**. Jangan pilih "semua aplikasi".
   - Untuk melihat nama package-nya: di daftar aplikasi MacroDroid, nama package biasanya tampil di bawah nama aplikasi. Bisa juga dilihat di *Pengaturan > Aplikasi > DANA Bisnis*. Isi nilai ini ke `NOTIF_BAYAR_PACKAGE`.
   - Filter teks: *mengandung* `diterima`.
3. **Aksi:** pilih *Web Interaction > HTTP Request*, lalu isi:
   - Metode: `POST`
   - URL: `https://clbinerltxwxobbtxfad.supabase.co/functions/v1/terima-notifikasi-bayar`
   - Header `x-notif-secret`: kata rahasia dari langkah 1.1
   - Header `Content-Type`: `application/json`
   - Body:
     ```json
     {"teks":"[judul notifikasi] [isi notifikasi]","package":"[package aplikasi]"}
     ```
     Isian dalam kurung siku dipilih lewat tombol *Magic Text* MacroDroid, misalnya `[notification_title]`, `[notification]` dan `[app_package]`. Nama persisnya mengikuti versi MacroDroid.
4. **Agar MacroDroid tidak dimatikan sistem:**
   - Beri izin **Akses notifikasi** ke MacroDroid.
   - Matikan **optimasi baterai** untuk MacroDroid dan DANA Bisnis.
   - Di Xiaomi, Oppo, Vivo atau Realme, aktifkan juga **Autostart**, lalu kunci MacroDroid di daftar aplikasi terbaru (ikon gembok).
   - Notifikasi DANA Bisnis harus tetap menyala, dan HP harus selalu tersambung internet.

## 3. Uji coba

1. Dari komputer, jalankan perintah berikut. Hasilnya harus `{"hasil":"ditolak"}` karena package-nya salah:
   ```powershell
   .\supabase\checks\uji_notifikasi_bayar.ps1 -Secret <rahasia> -Package com.whatsapp -Nominal 10037
   ```
2. Di aplikasi AdePulsa, buat top up QRIS kecil, lalu bayar **persis** sesuai total yang tampil. Saldo seharusnya bertambah dalam beberapa detik.
3. Jika saldo tidak bertambah, cek tabel `notifikasi_bayar` (kolom `hasil` dan `catatan`):
   - `Package tidak diizinkan`: nilai `NOTIF_BAYAR_PACKAGE` tidak sama dengan yang dikirim MacroDroid.
   - `Tidak ada kata uang masuk` atau `Nominal tidak ditemukan`: format notifikasi DANA berubah. Sesuaikan `supabase/functions/_shared/notif-bayar.ts`.
   - `tidak_cocok`: tidak ada pesanan menunggu dengan total itu, atau lebih dari satu pesanan.
