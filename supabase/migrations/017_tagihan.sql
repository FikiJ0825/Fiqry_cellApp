-- Migrasi 017: produk tagihan (pascabayar) dengan alur cek tagihan dulu, baru bayar
-- Jalankan di Supabase SQL Editor. Membutuhkan tabel produk, profiles dan transaksi yang sudah ada.
--
--   produk.tipe                  -> 'prabayar' (default) atau 'tagihan' (PLN, BPJS, TV, cicilan, gas, ...)
--   cek_tagihan                  -> satu baris per permintaan "Cek.KODE.IDPEL.PIN" ke WA Center
--   transaksi.cek_tagihan_id     -> cek tagihan yang dibayar oleh transaksi ini
--
-- Penulisan cek_tagihan hanya lewat edge function (service_role): cek-tagihan, wa-webhook, create-transaction.
-- Agen hanya boleh membaca miliknya sendiri. Realtime diaktifkan supaya layar Tagihan langsung
-- menampilkan hasil begitu WA Center membalas.

ALTER TABLE public.produk ADD COLUMN IF NOT EXISTS tipe text NOT NULL DEFAULT 'prabayar';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'produk_tipe_check' AND conrelid = 'public.produk'::regclass
  ) THEN
    ALTER TABLE public.produk
      ADD CONSTRAINT produk_tipe_check CHECK (tipe IN ('prabayar', 'tagihan'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.cek_tagihan (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agen_id          uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kode_produk      text NOT NULL,
  id_pelanggan     text NOT NULL,
  status           text NOT NULL DEFAULT 'menunggu'
                   CHECK (status IN ('menunggu', 'berhasil', 'gagal', 'dipakai', 'kedaluwarsa')),
  nominal_tagihan  integer,
  admin_provider   integer,
  admin_adepulsa   integer,
  total            integer,
  detail           jsonb,
  catatan          text,
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  kedaluwarsa_at   timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

CREATE INDEX IF NOT EXISTS cek_tagihan_agen_idx ON public.cek_tagihan (agen_id, dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS cek_tagihan_menunggu_idx ON public.cek_tagihan (dibuat_pada) WHERE status = 'menunggu';

ALTER TABLE public.cek_tagihan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cek_tagihan FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.cek_tagihan TO service_role;
GRANT SELECT ON public.cek_tagihan TO authenticated;

DROP POLICY IF EXISTS "agen baca cek tagihan sendiri" ON public.cek_tagihan;
CREATE POLICY "agen baca cek tagihan sendiri" ON public.cek_tagihan
  FOR SELECT USING (agen_id = auth.uid());

ALTER TABLE public.transaksi ADD COLUMN IF NOT EXISTS cek_tagihan_id uuid REFERENCES public.cek_tagihan(id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'cek_tagihan'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.cek_tagihan;
  END IF;
END $$;
