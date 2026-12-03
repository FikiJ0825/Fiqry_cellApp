-- Migrasi 019: hapus sisa top up otomatis Duitku (migrasi 009)
-- Keputusan pemilik 2026-12-03: Duitku tidak dipakai. Top up memakai QRIS statis (012) yang dikonfirmasi
-- otomatis lewat notifikasi DANA Bisnis (terima-notifikasi-bayar) atau manual oleh admin.
--
-- Edge Function buat-topup, cek-topup, duitku-callback sudah dihapus dari repo. Hapus juga di server:
--   npx supabase functions delete buat-topup
--   npx supabase functions delete cek-topup
--   npx supabase functions delete duitku-callback
-- dan secret DUITKU_* di Dashboard > Edge Functions > Secrets.

-- Fungsi kredit saldo Duitku: tanpa pemanggil lagi, dan satu-satunya jalur yang bisa menambah saldo
-- dari luar selain QRIS & admin. Dihapus.
DROP FUNCTION IF EXISTS public.kreditkan_topup(text, numeric, text);

-- Tabel riwayat topup_otomatis: dihapus hanya bila kosong (bila berisi, itu jejak audit saldo).
DO $$
BEGIN
  IF to_regclass('public.topup_otomatis') IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM public.topup_otomatis) THEN
    RAISE NOTICE 'topup_otomatis berisi data, tabel DIBIARKAN sebagai arsip (hanya bisa dibaca).';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'topup_otomatis'
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.topup_otomatis;
  END IF;

  DROP TABLE public.topup_otomatis;
END;
$$;
