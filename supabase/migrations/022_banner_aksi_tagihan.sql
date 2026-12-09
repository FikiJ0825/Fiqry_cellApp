-- Migrasi 022: banner boleh membuka layar Bayar Tagihan (tipe_aksi = 'tagihan', tanpa target_aksi)
-- Jalankan di Supabase SQL Editor. Hanya memperlonggar aturan; data banner yang ada tidak berubah.

BEGIN;

ALTER TABLE public.banner_promo DROP CONSTRAINT IF EXISTS banner_promo_tipe_aksi_check;
ALTER TABLE public.banner_promo
  ADD CONSTRAINT banner_promo_tipe_aksi_check
  CHECK (tipe_aksi IN ('produk', 'url_eksternal', 'tagihan', 'tidak_ada'));

COMMIT;
