import { createClient } from "https://esm.sh/@supabase/supabase-js@2.116.0";
import {
  CATATAN,
  formatKeDariPesan,
  type HasilBalasan,
  hitungTotalTagihan,
  type HasilCekTagihan,
  MAKS_FORMAT_KE,
  parseBalasan,
  parseBalasanCek,
  pilihSasaran,
  susunPesanRequest,
  susunPesanTersimpan,
} from "../_shared/balasan.ts";
import { kirimKeWaCenter } from "../_shared/wa-center.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Tipe klien diambil dari createClient yang sama dengan handler (tanpa generik skema), supaya rpc/update/select
// tidak berubah menjadi `never` seperti pada ReturnType<typeof createClient> yang polos.
function buatKlien() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}
type Klien = ReturnType<typeof buatKlien>;

interface TransaksiBerjalan {
  id: string;
  agen_id: string;
  kode_produk: string;
  nomor_tujuan: string;
  saldo_sebelum: number;
  saldo_sesudah: number;
  status?: string;
  pesan_request?: string;
}

function balas(isi: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(isi), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Perbandingan string tanpa bocor lewat waktu respons (panjang berbeda tetap ditolak)
function samaWaktuKonstan(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let beda = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) {
    beda |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  }
  return beda === 0;
}

// SN dan catatan untuk agen disimpan di langkah terpisah dan best-effort: kolomnya baru ada setelah
// migrasi 010, dan kegagalan di sini tidak boleh membatalkan perubahan status atau refund.
async function simpanDetail(
  supabase: Klien,
  transaksiId: string,
  detail: { sn?: string; catatan?: string },
): Promise<void> {
  const isi: Record<string, string> = {};
  if (detail.sn) isi.sn = detail.sn;
  if (detail.catatan) isi.catatan = detail.catatan;
  if (Object.keys(isi).length === 0) return;

  const { error } = await supabase.from("transaksi").update(isi).eq("id", transaksiId);
  if (error) console.error(`Gagal menyimpan sn/catatan transaksi ${transaksiId}:`, error.message);
}

// Tutup transaksi yang masih berjalan sebagai gagal dan kembalikan saldonya dalam satu langkah database
// (migrasi 023), jadi tidak mungkin berstatus gagal tetapi saldo belum kembali. Guard status di fungsi itu
// membuatnya hanya berlaku sekali. Error dilempar supaya webhook menjawab 500 dan bridge mengirim ulang.
async function gagalkanTransaksi(
  supabase: Klien,
  transaksi: TransaksiBerjalan,
  opsi: { catatan: string; catatanAdmin?: string },
): Promise<boolean> {
  const { data, error } = await supabase.rpc("gagalkan_transaksi", {
    p_transaksi_id: transaksi.id,
    p_catatan_admin: opsi.catatanAdmin ?? null,
  });
  if (error) throw new Error(`Gagal menggagalkan transaksi ${transaksi.id}: ${error.message}`);
  if (data !== true) return false;

  await simpanDetail(supabase, transaksi.id, { catatan: opsi.catatan });
  return true;
}

// Balasan tanpa identitas tidak dieksekusi, tetapi transaksi yang sedang berjalan diberi tanda supaya admin
// tahu ada balasan yang perlu dilihat di wa_log. Status dan saldo tidak disentuh.
async function tandaiPerluCek(supabase: Klien, kandidat: TransaksiBerjalan[], alasan: string): Promise<void> {
  const tanda = `[${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC] ${alasan}`;
  for (const t of kandidat) {
    const { error } = await supabase
      .from("transaksi")
      .update({ pesan_balasan_mentah: tanda })
      .eq("id", t.id)
      .in("status", ["pending", "diproses"]);
    if (error) console.error(`Gagal memberi tanda cek manual transaksi ${t.id}:`, error.message);
  }
}

async function kodeProdukTagihan(supabase: Klien): Promise<string[]> {
  const { data } = await supabase.from("produk").select("kode_produk").eq("tipe", "tagihan");
  return (data ?? []).map((p: { kode_produk: string }) => p.kode_produk);
}

// JW menolak karena produk + tujuan sama sudah pernah dibeli hari ini. Kirim ulang dengan format
// transaksi ganda KODE.N.TUJUAN.PIN (N = urutan), naik satu tiap kali JW masih menjawab duplikat.
async function tanganiDuplikat(supabase: Klien, hasil: HasilBalasan): Promise<Response> {
  let query = supabase
    .from("transaksi")
    .select("id, agen_id, kode_produk, nomor_tujuan, saldo_sebelum, saldo_sesudah, pesan_request")
    .eq("status", "pending")
    .order("dibuat_pada", { ascending: true })
    .limit(2);
  if (hasil.kode_produk) query = query.eq("kode_produk", hasil.kode_produk);
  if (hasil.nomor_tujuan) query = query.eq("nomor_tujuan", hasil.nomor_tujuan);

  const { data, error } = await query;
  const transaksi = pilihSasaran(hasil, (data ?? []) as TransaksiBerjalan[]);
  if (error || !transaksi) {
    return balas({ pesan: "Tidak ada transaksi pending yang cocok dengan balasan duplikat" });
  }

  const keBaru = formatKeDariPesan(transaksi.pesan_request) + 1;
  if (keBaru > MAKS_FORMAT_KE) {
    await gagalkanTransaksi(supabase, transaksi, {
      catatan: CATATAN.gandaTerlaluBanyak,
      catatanAdmin: `Duplikat di JW melebihi format ke-${MAKS_FORMAT_KE} (saldo dikembalikan)`,
    });
    return balas({ pesan: `Transaksi ${transaksi.id} digagalkan: duplikat melebihi batas` });
  }

  const pinMaster = Deno.env.get("PIN_MASTER");
  if (!pinMaster) {
    console.error("Env PIN_MASTER belum diatur, tidak bisa kirim ulang format transaksi ganda");
    await gagalkanTransaksi(supabase, transaksi, { catatan: CATATAN.internal });
    return balas({ pesan: "PIN_MASTER belum diatur, transaksi digagalkan" });
  }

  // Klaim dulu: update dijaga pesan_request lama, jadi balasan duplikat yang datang dua kali
  // (mis. bridge mengulang kirim) hanya memicu satu kirim ulang.
  const { data: klaim, error: klaimError } = await supabase
    .from("transaksi")
    .update({ pesan_request: susunPesanTersimpan(transaksi.kode_produk, transaksi.nomor_tujuan, keBaru) })
    .eq("id", transaksi.id)
    .eq("status", "pending")
    .eq("pesan_request", transaksi.pesan_request ?? "")
    .select("id");

  if (klaimError) {
    console.error("Gagal mengklaim kirim ulang transaksi ganda:", klaimError.message);
    return balas({ error: "Gagal memproses balasan duplikat" }, 500);
  }
  if (!klaim || klaim.length === 0) {
    return balas({ pesan: "Balasan duplikat sudah ditangani" });
  }

  const hasilKirim = await kirimKeWaCenter(
    susunPesanRequest(transaksi.kode_produk, transaksi.nomor_tujuan, pinMaster, keBaru),
  );

  if (hasilKirim === "terkirim") {
    return balas({ pesan: `Transaksi ${transaksi.id} dikirim ulang dengan format ke-${keBaru}` });
  }

  if (hasilKirim === "pasti_tidak_terkirim") {
    await gagalkanTransaksi(supabase, transaksi, {
      catatan: CATATAN.internal,
      catatanAdmin: "Gagal kirim ulang format transaksi ganda ke WA Bridge (saldo dikembalikan)",
    });
    return balas({ pesan: `Transaksi ${transaksi.id} digagalkan: kirim ulang tidak terkirim` });
  }

  // Pesan mungkin sudah sampai: jangan ditutup, supaya balasan susulan atau admin masih bisa menyelesaikan
  await supabase
    .from("transaksi")
    .update({ status: "diproses", pesan_balasan_mentah: "Kirim ulang format transaksi ganda tidak pasti, cek manual" })
    .eq("id", transaksi.id)
    .eq("status", "pending");
  return balas({ pesan: `Transaksi ${transaksi.id} menunggu: kirim ulang tidak pasti` });
}

// =====================
// TAGIHAN (PASCABAYAR)
// =====================

// Cek yang menunggu lebih lama dari ini dianggap sudah ditinggalkan layar agen (cek-tagihan juga menutupnya)
const BATAS_UMUR_CEK_DETIK = 300;
const MASA_BERLAKU_CEK_MENIT = 10;

function sejakBatasCek(): string {
  return new Date(Date.now() - BATAS_UMUR_CEK_DETIK * 1000).toISOString();
}

// Balasan sukses "Cek.": isi baris cek_tagihan milik agen yang menunggu dengan ID pelanggan yang sama.
// Total bayar dihitung di sini dengan tier agen; create-transaction menghitung ulang saat bayar.
async function tanganiCekBerhasil(supabase: Klien, cek: HasilCekTagihan): Promise<Response> {
  const { data: baris, error } = await supabase
    .from("cek_tagihan")
    .select("id, agen_id")
    .eq("status", "menunggu")
    .eq("id_pelanggan", cek.id_pelanggan)
    .gte("dibuat_pada", sejakBatasCek())
    .order("dibuat_pada", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error || !baris) return balas({ pesan: "Tidak ada cek tagihan menunggu yang cocok" });

  const { data: profil } = await supabase.from("profiles").select("tier").eq("id", baris.agen_id).maybeSingle();
  const tier = profil?.tier ?? null;
  const total = hitungTotalTagihan(cek.nominal_tagihan, cek.admin_provider, tier);

  const { data: diupdate, error: updateError } = await supabase
    .from("cek_tagihan")
    .update({
      status: "berhasil",
      nominal_tagihan: cek.nominal_tagihan,
      admin_provider: cek.admin_provider,
      admin_adepulsa: total - cek.nominal_tagihan - cek.admin_provider,
      total,
      detail: cek.detail,
      kedaluwarsa_at: new Date(Date.now() + MASA_BERLAKU_CEK_MENIT * 60_000).toISOString(),
    })
    .eq("id", baris.id)
    .eq("status", "menunggu")
    .select("id");
  if (updateError) {
    console.error("Gagal menyimpan hasil cek tagihan:", updateError.message);
    return balas({ error: "Gagal menyimpan hasil cek tagihan" }, 500);
  }
  if (!diupdate || diupdate.length === 0) return balas({ pesan: "Cek tagihan sudah ditangani balasan lain" });
  return balas({ pesan: `Cek tagihan ${baris.id} berhasil` });
}

// Balasan gagal singkat produk tagihan (ID pelanggan salah / sudah lunas). Bisa jawaban atas cek maupun atas
// bayar, jadi cari keduanya (dibatasi ke produk tagihan agar tidak menutup transaksi prabayar) dan ambil
// yang lebih dulu diminta; ID pelanggan di teks, bila ada, mempersempit pencarian.
async function tanganiGagalTagihan(supabase: Klien, hasil: HasilBalasan): Promise<Response> {
  let qCek = supabase
    .from("cek_tagihan")
    .select("id, dibuat_pada")
    .eq("status", "menunggu")
    .gte("dibuat_pada", sejakBatasCek())
    .order("dibuat_pada", { ascending: true })
    .limit(2);
  if (hasil.nomor_tujuan) qCek = qCek.eq("id_pelanggan", hasil.nomor_tujuan);
  const { data: daftarCek } = await qCek;
  const cek = daftarCek?.[0] ?? null;

  const kodeTagihan = await kodeProdukTagihan(supabase);

  type TransaksiTagihan = TransaksiBerjalan & { dibuat_pada: string };
  let daftarTrx: TransaksiTagihan[] = [];
  if (kodeTagihan.length > 0) {
    let qTrx = supabase
      .from("transaksi")
      .select("id, agen_id, kode_produk, nomor_tujuan, saldo_sebelum, saldo_sesudah, status, dibuat_pada")
      .in("status", ["pending", "diproses"])
      .in("kode_produk", kodeTagihan)
      .order("dibuat_pada", { ascending: true })
      .limit(2);
    if (hasil.nomor_tujuan) qTrx = qTrx.eq("nomor_tujuan", hasil.nomor_tujuan);
    const { data } = await qTrx;
    daftarTrx = (data ?? []) as TransaksiTagihan[];
  }
  const transaksi = daftarTrx[0] ?? null;

  if (!cek && !transaksi) return balas({ pesan: "Tidak ada cek atau transaksi tagihan yang cocok" });

  // Tanpa ID pelanggan di teks, hanya cek tagihan (tidak menyangkut uang) yang boleh ditutup, dan hanya bila
  // satu-satunya yang menunggu. Transaksi tidak pernah di-refund berdasarkan balasan tanpa identitas.
  if (!hasil.nomor_tujuan) {
    if (daftarTrx.length > 0 || (daftarCek?.length ?? 0) !== 1) {
      console.warn("Balasan gagal tagihan tanpa ID pelanggan, dibiarkan untuk dicek admin");
      if (daftarTrx.length > 0) await tandaiPerluCek(supabase, daftarTrx, "Ada balasan gagal tanpa ID pelanggan, cek manual di wa_log");
      return balas({ pesan: "Balasan tanpa ID pelanggan tidak diterapkan: cek manual" });
    }
  }

  const pilihTransaksi = transaksi && (!cek || transaksi.dibuat_pada <= cek.dibuat_pada);
  if (pilihTransaksi && transaksi) {
    const ditutup = await gagalkanTransaksi(supabase, transaksi, {
      catatan: hasil.catatan ?? CATATAN.gagalUmum,
    });
    return balas({ pesan: ditutup ? `Transaksi tagihan ${transaksi.id} digagalkan` : "Transaksi sudah ditangani" });
  }

  const { error } = await supabase
    .from("cek_tagihan")
    .update({ status: "gagal", catatan: hasil.catatan ?? null })
    .eq("id", cek!.id)
    .eq("status", "menunggu");
  if (error) {
    console.error("Gagal menutup cek tagihan:", error.message);
    return balas({ error: "Gagal menutup cek tagihan" }, 500);
  }
  return balas({ pesan: `Cek tagihan ${cek!.id} gagal` });
}

// =====================
// MAIN HANDLER
// =====================
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Webhook ini verify_jwt = false (lihat config.toml) dan URL-nya publik. Tanpa pengecekan
  // ini siapa pun bisa mengirim balasan "gagal"/"SUCCESS" palsu dan memicu refund / bonus.
  // wa-bridge mengirim Authorization: Bearer <WA_BRIDGE_SECRET>, secret bersama yang stabil.
  // Jangan menggantungkan ini hanya pada SUPABASE_SERVICE_ROLE_KEY: secret bawaan Supabase bisa
  // diganti otomatis (terjadi 2026-11-04) sehingga kunci di .env bridge tidak lagi sama dan semua
  // balasan ditolak 401. Kunci service role tetap diterima agar tidak memutus pemakai lama.
  const diterima = [
    Deno.env.get("WA_BRIDGE_SECRET"),
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  ].filter((nilai): nilai is string => Boolean(nilai));
  const header = req.headers.get("Authorization") ?? "";
  if (!diterima.some((nilai) => samaWaktuKonstan(header, `Bearer ${nilai}`))) {
    return balas({ error: "Unauthorized" }, 401);
  }

  try {
    const supabase = buatKlien();

    const body = await req.json();
    const { nomor, pesan } = body;

    if (typeof pesan !== "string" || !pesan.trim()) {
      return balas({ error: "Field pesan wajib diisi" }, 400);
    }

    // 1. LOG PESAN MASUK KE wa_log
    // Teks mentah hanya boleh ada di sini (khusus admin): memuat saldo & harga modal master.
    const { error: logError } = await supabase.from("wa_log").insert({
      arah: "masuk",
      nomor: nomor ?? null,
      pesan,
    });
    if (logError) {
      console.error("Gagal menulis wa_log:", logError.message);
    }

    // 1B. BALASAN SUKSES "Cek." TAGIHAN (bentuk `IDPEL/…/Rp…/Adm…`), bukan transaksi
    const cek = parseBalasanCek(pesan);
    if (cek) return await tanganiCekBerhasil(supabase, cek);

    // 2. PARSE BALASAN
    const hasil = parseBalasan(pesan);

    if (hasil.tipe === "tidak_dikenal") {
      return balas({ pesan: "Balasan tidak dikenal, diabaikan" });
    }

    if (hasil.tagihan) {
      return await tanganiGagalTagihan(supabase, hasil);
    }

    if (hasil.tipe === "duplikat") {
      return await tanganiDuplikat(supabase, hasil);
    }

    const statusBaru =
      hasil.tipe === "berhasil" ? "berhasil" :
      hasil.tipe === "diproses" ? "diproses" : "gagal";

    // 3. MATCHING KE TRANSAKSI YANG MASIH BERJALAN
    // Aturan pemilihan ada di pilihSasaran(): tanpa nomor tujuan, balasan sukses tidak pernah ditebak.
    // - balasan "diproses" hanya boleh menggeser transaksi yang masih pending
    // - balasan final (berhasil/gagal) boleh menutup pending maupun diproses
    //   (sebelumnya transaksi yang sudah "diproses" tidak pernah bisa selesai)
    const statusBisaDiubah = statusBaru === "diproses" ? ["pending"] : ["pending", "diproses"];

    let query = supabase
      .from("transaksi")
      .select("id, agen_id, kode_produk, nomor_tujuan, saldo_sebelum, saldo_sesudah, status")
      .in("status", statusBisaDiubah)
      .order("dibuat_pada", { ascending: true })
      .limit(2);

    if (hasil.kode_produk) query = query.eq("kode_produk", hasil.kode_produk);
    if (hasil.nomor_tujuan) query = query.eq("nomor_tujuan", hasil.nomor_tujuan);
    // Balasan "REF:…" (nomor tanpa kode produk) hanya untuk tagihan, jangan menutup token prabayar
    if (hasil.nomor_tujuan && !hasil.kode_produk) {
      query = query.in("kode_produk", await kodeProdukTagihan(supabase));
    }

    const { data, error: transaksiError } = await query;
    if (transaksiError) {
      console.error("Gagal mencari transaksi:", transaksiError.message);
      return balas({ error: "Gagal mencari transaksi" }, 500);
    }

    const kandidat = (data ?? []) as TransaksiBerjalan[];
    const transaksi = pilihSasaran(hasil, kandidat);

    if (!transaksi) {
      // Tidak ada yang cocok, atau tanpa nomor tujuan: pesan aslinya tersimpan di wa_log untuk dicek admin
      console.warn(`Balasan ${hasil.tipe} tidak diterapkan ke transaksi mana pun`);
      if (hasil.tipe === "gagal" && !hasil.nomor_tujuan) {
        await tandaiPerluCek(supabase, kandidat, "Ada balasan gagal tanpa nomor tujuan, cek manual di wa_log");
      }
      return balas({ pesan: "Tidak ada transaksi berjalan yang bisa dipastikan cocok" });
    }

    // 4. GAGAL: ubah status + refund dalam satu langkah
    if (statusBaru === "gagal") {
      const ditutup = await gagalkanTransaksi(supabase, transaksi, { catatan: hasil.catatan ?? CATATAN.gagalUmum });
      return balas({
        pesan: ditutup
          ? `Transaksi ${transaksi.id} diupdate menjadi gagal`
          : "Transaksi sudah diproses oleh balasan lain, diabaikan",
      });
    }

    // 5. BERHASIL / DIPROSES (idempotent)
    // Guard .in("status", ...) membuat update hanya berlaku sekali: kalau balasan yang sama
    // datang dua kali / dua request balapan, yang kedua mendapat 0 baris dan berhenti di sini,
    // sehingga bonus tidak terpanggil dua kali.
    const { data: diupdate, error: updateError } = await supabase
      .from("transaksi")
      .update({ status: statusBaru })
      .eq("id", transaksi.id)
      .in("status", statusBisaDiubah)
      .select("id");

    if (updateError) {
      console.error("Gagal update status transaksi:", updateError.message);
      return balas({ error: "Gagal update status transaksi" }, 500);
    }

    if (!diupdate || diupdate.length === 0) {
      return balas({ pesan: "Transaksi sudah diproses oleh balasan lain, diabaikan" });
    }

    // SN + catatan untuk halaman Detail Transaksi di app. Progres referral (naik Master) & bonus harian
    // dihitung trigger trg_transaksi_berhasil_upd (migrasi 018) bersama perubahan status di atas.
    await simpanDetail(supabase, transaksi.id, { sn: hasil.sn, catatan: hasil.catatan });

    return balas({ pesan: `Transaksi ${transaksi.id} diupdate menjadi ${statusBaru}` });

  } catch (err) {
    console.error("wa-webhook error:", err);
    return balas({ error: "Terjadi kesalahan sistem" }, 500);
  }
});
