# Hapus akun atas permintaan (lewat email/WhatsApp)

Pengguna yang masih bisa membuka aplikasi menghapus akun sendiri (Profil > Hapus Akun, Edge Function `hapus-akun`).
Panduan ini untuk pengguna yang tidak bisa membuka aplikasi dan meminta lewat adepulsa10@gmail.com atau WhatsApp admin.

## 1. Verifikasi
Pastikan permintaan datang dari **nomor WhatsApp yang terdaftar** di akun itu (balas lewat WhatsApp ke nomor tersebut).

## 2. Syarat
`anonimkan_akun` menolak bila: akun admin, saldo bukan Rp0, ada bonus referral belum selesai, atau masih ada
transaksi berjalan. Bila ditolak, beri tahu pengguna apa yang perlu diselesaikan.

## 3. Jalankan di SQL Editor (satu blok)
Ganti `<UUID-AKUN>` dengan `profiles.id` (cari dari nomor WhatsApp: `select id from profiles where nomor_wa = '62812...'`).

```sql
do $$
declare
  v_id uuid := '<UUID-AKUN>';
  v_hasil jsonb;
begin
  v_hasil := public.anonimkan_akun(v_id);  -- data pribadi dikosongkan; error bila syarat tidak terpenuhi

  -- Kunci akun login supaya nomor yang sama bisa mendaftar lagi dan akun lama tidak bisa dipakai
  update auth.users
     set email = v_hasil->>'email_baru',
         encrypted_password = '',
         banned_until = 'infinity',
         raw_user_meta_data = '{}'::jsonb
   where id = v_id;
end $$;
```

## 4. Foto profil
Dashboard > Storage > bucket `avatar` > folder bernama `UUID-AKUN` > hapus semua file di dalamnya.

## 5. Catat
Catat tanggal permintaan dan penyelesaian (batas janji di Kebijakan Privasi: 14 hari).
