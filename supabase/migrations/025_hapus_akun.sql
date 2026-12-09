-- 025: hapus akun (anonimkan data pribadi)
--
-- Akun tidak dihapus baris demi baris karena transaksi.agen_id berstatus ON DELETE RESTRICT dan riwayat
-- transaksi perlu tetap ada untuk pembukuan. Yang dilakukan: data pribadi dikosongkan atau diganti, profil
-- dinonaktifkan, lalu Edge Function hapus-akun mengganti email login, mengunci akun Auth, dan menghapus foto.
--
-- Syarat (diperiksa di sini, di dalam satu transaksi database): bukan admin, saldo Rp0, tidak ada bonus
-- yang belum diklaim atau klaim yang masih diproses, dan tidak ada transaksi yang masih berjalan.
-- Hanya service_role (Edge Function) yang boleh memanggil. Aman dijalankan ulang.

CREATE OR REPLACE FUNCTION public.anonimkan_akun(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profil public.profiles%ROWTYPE;
  v_email_baru text;
BEGIN
  SELECT * INTO v_profil FROM public.profiles WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun tidak ditemukan' USING ERRCODE = 'P0001', DETAIL = 'TIDAK_ADA';
  END IF;

  IF v_profil.role = 'admin' THEN
    RAISE EXCEPTION 'Akun admin tidak bisa dihapus lewat aplikasi' USING ERRCODE = 'P0001', DETAIL = 'ADMIN';
  END IF;

  IF v_profil.nomor_wa IS NULL AND v_profil.aktif = false AND v_profil.nama = 'Pengguna terhapus' THEN
    RAISE EXCEPTION 'Akun sudah dihapus' USING ERRCODE = 'P0001', DETAIL = 'SUDAH_DIHAPUS';
  END IF;

  IF v_profil.saldo <> 0 THEN
    RAISE EXCEPTION 'Saldo harus Rp0 sebelum akun dihapus' USING ERRCODE = 'P0001', DETAIL = 'SALDO_TIDAK_NOL';
  END IF;

  IF v_profil.saldo_bonus_pending > 0
     OR EXISTS (SELECT 1 FROM public.klaim_bonus WHERE agen_id = p_id AND status = 'pending') THEN
    RAISE EXCEPTION 'Bonus referral belum selesai diklaim' USING ERRCODE = 'P0001', DETAIL = 'BONUS_BELUM_SELESAI';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.transaksi
     WHERE agen_id = p_id AND status IN ('pending', 'diproses', 'menunggu_pembayaran')
  ) THEN
    RAISE EXCEPTION 'Masih ada transaksi yang berjalan' USING ERRCODE = 'P0001', DETAIL = 'TRANSAKSI_BERJALAN';
  END IF;

  v_email_baru := 'dihapus-' || p_id::text || '@apppulsa.invalid';

  -- Data pribadi yang tidak perlu disimpan lagi
  DELETE FROM public.pin_agen    WHERE agen_id = p_id;
  DELETE FROM public.notifikasi  WHERE agen_id = p_id;
  DELETE FROM public.cek_tagihan WHERE agen_id = p_id;
  IF v_profil.nomor_wa IS NOT NULL THEN
    DELETE FROM public.otp_wa WHERE nomor_wa = v_profil.nomor_wa;
  END IF;

  UPDATE public.profiles
     SET nama = 'Pengguna terhapus',
         nomor_wa = NULL,
         email_auth = v_email_baru,
         foto_url = NULL,
         kode_referral = NULL,
         aktif = false
   WHERE id = p_id;

  RETURN jsonb_build_object('email_baru', v_email_baru);
END;
$$;

REVOKE ALL ON FUNCTION public.anonimkan_akun(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anonimkan_akun(uuid) TO service_role;
