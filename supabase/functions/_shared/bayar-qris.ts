import { susunPesanRequest } from "./balasan.ts";
import { kirimKeWaCenter } from "./wa-center.ts";

// Logika bersama "pesanan QRIS sudah dibayar -> kirim ke WA Center".
// Dipakai oleh konfirmasi-bayar-qris (admin) dan, nanti, penerima notifikasi pembayaran otomatis.

export type HasilBayarQris =
  | { ok: true }
  | { ok: false; kode: "TIDAK_MENUNGGU" | "KONFIG" | "GAGAL_KIRIM"; pesan: string };

// deno-lint-ignore no-explicit-any
export async function prosesBayarQris(supabase: any, transaksiId: string): Promise<HasilBayarQris> {
  const pinMaster = Deno.env.get("PIN_MASTER");
  if (!pinMaster) {
    console.error("Env PIN_MASTER belum diatur");
    return { ok: false, kode: "KONFIG", pesan: "Konfigurasi server belum lengkap" };
  }

  // Atomik: hanya satu pemanggil yang berhasil mengubah menunggu_pembayaran -> pending
  const { data: trx, error } = await supabase.rpc("tandai_dibayar_qris", {
    p_transaksi_id: transaksiId,
  });
  if (error) {
    console.error("tandai_dibayar_qris gagal:", error.message);
    return { ok: false, kode: "KONFIG", pesan: "Gagal memproses pembayaran" };
  }
  if (!trx) {
    return { ok: false, kode: "TIDAK_MENUNGGU", pesan: "Pesanan tidak lagi menunggu pembayaran" };
  }

  const pesan = susunPesanRequest(trx.kode_produk, trx.nomor_tujuan, pinMaster, 1);
  const hasilKirim = await kirimKeWaCenter(pesan);
  if (hasilKirim === "terkirim") return { ok: true };

  // Pembayaran sudah diterima tetapi pesan gagal dikirim.
  // "pasti_tidak_terkirim": aman dikreditkan ke saldo pengguna (setara refund transaksi saldo).
  // "tidak_pasti": pesan mungkin sudah sampai, jangan kredit otomatis; admin cek manual.
  let direfund = hasilKirim === "pasti_tidak_terkirim";
  if (direfund) {
    // Status gagal + kredit saldo dalam satu langkah (migrasi 023)
    const { error: gagalError } = await supabase.rpc("gagalkan_transaksi", {
      p_transaksi_id: trx.id,
      p_catatan_admin: "Gagal mengirim ke WA Bridge (pembayaran QRIS dikreditkan ke saldo)",
    });
    if (gagalError) {
      console.error(`KREDIT SALDO GAGAL transaksi ${trx.id} (agen ${trx.agen_id}, Rp${trx.harga}):`, gagalError.message);
      direfund = false;
    }
  }

  // Tidak pasti -> "diproses", supaya balasan susulan atau admin masih bisa menyelesaikannya
  await supabase
    .from("transaksi")
    .update(
      direfund
        ? { catatan: "Pembayaran diterima tetapi transaksi gagal diproses. Nilainya sudah masuk ke saldo Anda." }
        : {
          status: "diproses",
          pesan_balasan_mentah: "Pengiriman ke WA Bridge tidak pasti, cek manual",
          catatan: "Pembayaran diterima, pesanan sedang dicek. Hubungi admin bila terlalu lama.",
        },
    )
    .eq("id", trx.id);

  return {
    ok: false,
    kode: "GAGAL_KIRIM",
    pesan: direfund
      ? "Gagal menghubungi server transaksi, pembayaran dikreditkan ke saldo pengguna."
      : "Pengiriman tidak pasti, cek manual sebelum mencoba lagi.",
  };
}
