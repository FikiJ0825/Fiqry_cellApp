-- Membatalkan migrasi 020: kembalikan nama dan status aktif semua produk yang diubah.
-- (Kolom harga_normal_* dan tabel cadangan dibiarkan; hapus manual bila benar-benar tidak dipakai.)
UPDATE public.produk p
   SET nama = c.nama_lama,
       aktif = c.aktif_lama
  FROM public.produk_cadangan_020 c
 WHERE p.id = c.id;
