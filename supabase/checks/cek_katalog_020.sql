-- Cek pasca-migrasi 020 (hanya membaca). Hasil yang diharapkan di komentar.
SELECT count(*) AS produk_dicadangkan FROM public.produk_cadangan_020;                      -- 1341
SELECT count(*) AS nama_sesuai_pratinjau
  FROM public.produk p JOIN public.produk_cadangan_020 c ON c.id = p.id
 WHERE c.nama_lama <> c.nama_baru AND p.nama = c.nama_baru;                                  -- 1225
SELECT count(*) AS nonaktif_sesuai_pratinjau
  FROM public.produk p JOIN public.produk_cadangan_020 c ON c.id = p.id
 WHERE c.nonaktifkan AND NOT p.aktif;                                                         -- 116
SELECT kategori, count(*) FILTER (WHERE aktif) AS aktif, count(*) FILTER (WHERE NOT aktif) AS nonaktif
  FROM public.produk GROUP BY kategori ORDER BY kategori;
SELECT count(*) AS kolom_harga_normal_ada FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'produk' AND column_name LIKE 'harga_normal_%';  -- 2
