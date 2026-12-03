-- Migrasi 018: kunci profil, progres tier lewat trigger, ubah tier admin, batas OTP per IP
-- Jalankan di Supabase SQL Editor. Setelah itu deploy ulang wa-webhook, kirim-otp, dan deploy ganti-nomor.
--
-- Masalah yang ditutup (audit 2026-12-03):
--   1. Klien bisa mengisi profiles.direferensikan_oleh kapan saja (whitelist 008), melewati aturan
--      pasang_referral (maks. 1 hari, bukan kode sendiri) -> referral palsu untuk naik Master.
--   2. Klien bisa mengganti profiles.nomor_wa tanpa OTP dan "menduduki" nomor orang lain.
--      Sekarang hanya lewat Edge Function ganti-nomor (OTP ke nomor baru).
--   3. foto_url bisa diisi URL luar mana pun; sekarang harus file di bucket avatar milik sendiri.
--   4. Progres referral & bonus harian dipanggil terpisah oleh wa-webhook SETELAH status disimpan;
--      bila RPC gagal, progres hilang. Sekarang lewat trigger di transaksi (atomik, semua jalur).
--   5. Dua referral menyelesaikan transaksi ke-3 bersamaan -> kenaikan Master bisa terlewat (race).
--   6. Toggle Master manual dari admin tidak mengisi transaksi_terakhir_pada -> diturunkan lagi
--      oleh downgrade_tier_tidak_aktif malam itu juga.
--   7. kirim-otp hanya dibatasi per nomor -> bisa dipakai spam WhatsApp ke ribuan nomor.
--
-- Urutan aman: fungsi lama update_referral_progress / cek_bonus_transaksi_harian dibuat TIDAK
-- melakukan apa-apa, sehingga wa-webhook versi lama yang masih memanggilnya tidak menghitung dua kali.

-- =============================================================================
-- 1. Trigger penjaga kolom profiles: klien hanya boleh mengubah nama & foto_url
-- =============================================================================
CREATE OR REPLACE FUNCTION public.jaga_kolom_profiles()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  kolom_boleh text[] := ARRAY['nama', 'foto_url', 'diperbarui_pada'];
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF (to_jsonb(NEW) - kolom_boleh) IS DISTINCT FROM (to_jsonb(OLD) - kolom_boleh) THEN
    RAISE EXCEPTION 'Perubahan kolom ini tidak diizinkan'
      USING ERRCODE = '42501';
  END IF;

  -- foto_url hanya boleh NULL atau file di bucket avatar dalam folder milik sendiri
  IF NEW.foto_url IS DISTINCT FROM OLD.foto_url
     AND NEW.foto_url IS NOT NULL
     AND position('/storage/v1/object/public/avatar/' || NEW.id::text || '/' IN NEW.foto_url) = 0 THEN
    RAISE EXCEPTION 'Foto profil tidak valid'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

-- Jalur klien pasang_referral sudah diganti Edge Function daftar -> pasang_referral_untuk (service_role)
REVOKE EXECUTE ON FUNCTION public.pasang_referral(text) FROM PUBLIC, anon, authenticated;

-- =============================================================================
-- 2. Nomor WA unik (hanya dipasang bila belum ada data ganda)
-- =============================================================================
DO $$
BEGIN
  -- Sudah ada constraint UNIQUE pada nomor_wa saja (di database produksi: profiles_nomor_wa_key)
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.profiles'::regclass AND contype = 'u'
       AND conkey = ARRAY[(SELECT attnum FROM pg_attribute
                            WHERE attrelid = 'public.profiles'::regclass AND attname = 'nomor_wa')]
  ) THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT nomor_wa FROM public.profiles
     WHERE nomor_wa IS NOT NULL
     GROUP BY nomor_wa HAVING count(*) > 1
  ) THEN
    RAISE NOTICE 'Ada nomor_wa ganda, constraint UNIQUE TIDAK dipasang. Bereskan datanya lalu jalankan ulang bagian ini.';
    RETURN;
  END IF;

  ALTER TABLE public.profiles ADD CONSTRAINT profiles_nomor_wa_unik UNIQUE (nomor_wa);
END;
$$;

-- =============================================================================
-- 3. Progres referral & bonus harian (logika sama dengan 007, ditambah kunci per pereferensi)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.proses_progres_referral(p_agen uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c_transaksi_per_referral CONSTANT int := 3;
  c_referral_untuk_master  CONSTANT int := 5;
  v_pereferensi uuid;
BEGIN
  UPDATE profiles SET transaksi_terakhir_pada = now() WHERE id = p_agen;

  SELECT pereferensi_id INTO v_pereferensi
    FROM referral_tracking
   WHERE direferensikan_id = p_agen;

  IF v_pereferensi IS NULL THEN
    RETURN;
  END IF;

  -- Semua perhitungan untuk satu pereferensi berjalan bergantian, jadi dua referral yang
  -- mencapai transaksi ke-3 bersamaan tetap saling melihat dan kenaikan tidak terlewat.
  PERFORM pg_advisory_xact_lock(hashtext('referral:' || v_pereferensi::text));

  UPDATE referral_tracking
     SET jumlah_transaksi_sukses = jumlah_transaksi_sukses + 1,
         syarat_terpenuhi = (jumlah_transaksi_sukses + 1) >= c_transaksi_per_referral
   WHERE direferensikan_id = p_agen;

  IF (SELECT count(*)
        FROM referral_tracking
       WHERE pereferensi_id = v_pereferensi
         AND syarat_terpenuhi) >= c_referral_untuk_master THEN
    UPDATE profiles
       SET tier = 'master',
           transaksi_terakhir_pada = CASE
             WHEN transaksi_terakhir_pada IS NULL
               OR transaksi_terakhir_pada < now() - interval '2 months'
             THEN now()
             ELSE transaksi_terakhir_pada
           END
     WHERE id = v_pereferensi
       AND tier <> 'master';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.proses_bonus_harian(p_agen uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c_bonus     CONSTANT numeric := 5000;
  c_kelipatan CONSTANT int := 10;
  v_tier   text;
  v_jumlah int;
BEGIN
  SELECT tier INTO v_tier FROM profiles WHERE id = p_agen FOR UPDATE;

  IF v_tier IS DISTINCT FROM 'master' THEN
    RETURN;
  END IF;

  SELECT count(*) INTO v_jumlah
    FROM transaksi
   WHERE agen_id = p_agen
     AND status = 'berhasil'
     AND dibuat_pada >= date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';

  IF v_jumlah > 0 AND v_jumlah % c_kelipatan = 0 THEN
    UPDATE profiles
       SET saldo_bonus_pending = saldo_bonus_pending + c_bonus
     WHERE id = p_agen;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.proses_progres_referral(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.proses_bonus_harian(uuid)     FROM PUBLIC, anon, authenticated;

-- Trigger: dijalankan dalam transaksi yang sama dengan perubahan status, dari jalur mana pun
-- (wa-webhook, selesaikan_transaksi_admin, SQL Editor).
CREATE OR REPLACE FUNCTION public.trg_transaksi_berhasil()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.proses_progres_referral(NEW.agen_id);
  PERFORM public.proses_bonus_harian(NEW.agen_id);
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.trg_transaksi_berhasil() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_transaksi_berhasil_upd ON public.transaksi;
CREATE TRIGGER trg_transaksi_berhasil_upd
AFTER UPDATE OF status ON public.transaksi
FOR EACH ROW
WHEN (NEW.status = 'berhasil' AND OLD.status IS DISTINCT FROM 'berhasil')
EXECUTE FUNCTION public.trg_transaksi_berhasil();

DROP TRIGGER IF EXISTS trg_transaksi_berhasil_ins ON public.transaksi;
CREATE TRIGGER trg_transaksi_berhasil_ins
AFTER INSERT ON public.transaksi
FOR EACH ROW
WHEN (NEW.status = 'berhasil')
EXECUTE FUNCTION public.trg_transaksi_berhasil();

-- Fungsi lama dipertahankan agar wa-webhook versi lama tidak error, tetapi tidak menghitung apa pun
-- (trigger di atas yang sekarang menghitung). Boleh di-DROP setelah wa-webhook baru ter-deploy.
CREATE OR REPLACE FUNCTION public.update_referral_progress(user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$ BEGIN RETURN; END; $$;

CREATE OR REPLACE FUNCTION public.cek_bonus_transaksi_harian(user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$ BEGIN RETURN; END; $$;

REVOKE EXECUTE ON FUNCTION public.update_referral_progress(uuid)   FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cek_bonus_transaksi_harian(uuid) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.update_referral_progress(uuid)   TO service_role;
GRANT  EXECUTE ON FUNCTION public.cek_bonus_transaksi_harian(uuid) TO service_role;

-- selesaikan_transaksi_admin (005) tanpa panggilan progres manual: trigger yang menghitung
CREATE OR REPLACE FUNCTION public.selesaikan_transaksi_admin(p_transaksi_id uuid, p_status text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trx public.transaksi%ROWTYPE;
  v_refund numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Hanya admin yang boleh menyelesaikan transaksi' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('berhasil', 'gagal') THEN
    RAISE EXCEPTION 'Status harus berhasil atau gagal' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_trx FROM public.transaksi WHERE id = p_transaksi_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan' USING ERRCODE = 'P0001';
  END IF;

  IF v_trx.status NOT IN ('pending', 'diproses') THEN
    RAISE EXCEPTION 'Transaksi sudah final (%)', v_trx.status USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.transaksi
     SET status = p_status,
         pesan_balasan_mentah = COALESCE(pesan_balasan_mentah, '') || ' [ditandai manual oleh admin]'
   WHERE id = p_transaksi_id;

  IF p_status = 'gagal' THEN
    v_refund := v_trx.saldo_sebelum - v_trx.saldo_sesudah;
    IF v_refund > 0 THEN
      PERFORM public.refund_saldo(v_trx.agen_id, v_refund);
    END IF;
  END IF;

  RETURN p_status;
END;
$$;

REVOKE ALL ON FUNCTION public.selesaikan_transaksi_admin(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.selesaikan_transaksi_admin(uuid, text) TO authenticated;

-- =============================================================================
-- 4. Ubah tier oleh admin (menggantikan update langsung dari agen-detail.tsx)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.ubah_tier_admin(p_agen uuid, p_tier text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Hanya admin yang boleh mengubah tier' USING ERRCODE = '42501';
  END IF;

  IF p_tier NOT IN ('biasa', 'master') THEN
    RAISE EXCEPTION 'Tier harus biasa atau master' USING ERRCODE = 'P0001';
  END IF;

  -- Master manual mendapat masa tenggang 2 bulan seperti kenaikan otomatis
  UPDATE profiles
     SET tier = p_tier,
         transaksi_terakhir_pada = CASE
           WHEN p_tier = 'master'
            AND (transaksi_terakhir_pada IS NULL OR transaksi_terakhir_pada < now() - interval '2 months')
           THEN now()
           ELSE transaksi_terakhir_pada
         END
   WHERE id = p_agen;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agen tidak ditemukan' USING ERRCODE = 'P0001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.ubah_tier_admin(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ubah_tier_admin(uuid, text) TO authenticated;

-- =============================================================================
-- 5. Progres menuju Master untuk agen yang sedang login (ditampilkan di Profil)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.progres_master_saya()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'valid',   count(*) FILTER (WHERE syarat_terpenuhi),
    'menunggu', count(*) FILTER (WHERE NOT syarat_terpenuhi),
    'target',  5,
    'transaksi_per_referral', 3
  )
  FROM referral_tracking
  WHERE pereferensi_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.progres_master_saya() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.progres_master_saya() TO authenticated;

-- =============================================================================
-- 6. Batas kirim OTP per IP dan global (dipanggil kirim-otp & ganti-nomor lewat service_role)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.otp_permintaan (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip          text NOT NULL,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS otp_permintaan_ip_idx ON public.otp_permintaan (ip, dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS otp_permintaan_waktu_idx ON public.otp_permintaan (dibuat_pada DESC);

ALTER TABLE public.otp_permintaan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.otp_permintaan FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.otp_permintaan TO service_role;

CREATE OR REPLACE FUNCTION public.catat_permintaan_otp(p_ip text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c_maks_per_ip   CONSTANT int := 10;   -- per jam
  c_maks_global   CONSTANT int := 300;  -- per jam, semua pengguna
  v_ip text := coalesce(nullif(btrim(p_ip), ''), 'tidak-diketahui');
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('otp_ip:' || v_ip));

  IF (SELECT count(*) FROM otp_permintaan
       WHERE ip = v_ip AND dibuat_pada > now() - interval '1 hour') >= c_maks_per_ip THEN
    RAISE EXCEPTION 'Terlalu banyak permintaan kode dari jaringan ini. Coba lagi nanti' USING ERRCODE = 'P0001';
  END IF;

  IF (SELECT count(*) FROM otp_permintaan
       WHERE dibuat_pada > now() - interval '1 hour') >= c_maks_global THEN
    RAISE EXCEPTION 'Layanan kode verifikasi sedang sibuk. Coba lagi beberapa saat lagi' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO otp_permintaan (ip) VALUES (v_ip);
  DELETE FROM otp_permintaan WHERE dibuat_pada < now() - interval '1 day';
END;
$$;

REVOKE ALL ON FUNCTION public.catat_permintaan_otp(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catat_permintaan_otp(text) TO service_role;

-- Pengerasan kecil: fungsi cron (dibuat di Studio) belum punya search_path tetap
ALTER FUNCTION public.downgrade_tier_tidak_aktif() SET search_path = public;

-- =============================================================================
-- TEST (lihat supabase/checks/cek_018.sql)
-- =============================================================================
