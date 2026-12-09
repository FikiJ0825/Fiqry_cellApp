-- Membatalkan migrasi 021: kembalikan nama, kategori, dan status aktif produk yang dipindah ke Paket Telpon.
-- (Tabel cadangan dibiarkan; hapus manual bila sudah tidak dipakai.)
UPDATE public.produk p
   SET nama = c.nama_lama,
       kategori = c.kategori_lama,
       aktif = c.aktif_lama
  FROM public.produk_cadangan_021 c
 WHERE p.id = c.id;
