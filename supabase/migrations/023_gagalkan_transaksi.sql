-- 023: gagalkan transaksi dan kembalikan saldo dalam satu langkah
--
-- Sebelumnya Edge Function mengubah status lalu memanggil refund_saldo secara terpisah; bila langkah kedua
-- gagal, transaksi tercatat gagal tetapi saldo tidak kembali. Fungsi ini melakukan keduanya sekaligus.
--
-- Jalankan SEBELUM men-deploy wa-webhook, create-transaction, konfirmasi-bayar-qris, dan
-- terima-notifikasi-bayar versi baru. Aman dijalankan ulang.

CREATE OR REPLACE FUNCTION public.gagalkan_transaksi(
  p_transaksi_id uuid,
  p_catatan_admin text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trx public.transaksi%ROWTYPE;
BEGIN
  -- Hanya transaksi yang masih berjalan; panggilan kedua tidak mengubah apa pun (tidak ada refund dobel)
  UPDATE public.transaksi
     SET status = 'gagal',
         pesan_balasan_mentah = COALESCE(p_catatan_admin, pesan_balasan_mentah)
   WHERE id = p_transaksi_id
     AND status IN ('pending', 'diproses')
  RETURNING * INTO v_trx;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Pesanan QRIS yang sudah dibayar juga tercatat di sini (lihat tandai_dibayar_qris, migrasi 011)
  IF v_trx.saldo_sebelum - v_trx.saldo_sesudah > 0 THEN
    PERFORM public.refund_saldo(v_trx.agen_id, v_trx.saldo_sebelum - v_trx.saldo_sesudah);
  END IF;

  RETURN true;
END;
$$;

-- Hanya server (Edge Function) yang boleh memanggil
REVOKE ALL ON FUNCTION public.gagalkan_transaksi(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gagalkan_transaksi(uuid, text) TO service_role;
