import { createClient } from "https://esm.sh/@supabase/supabase-js@2.116.0";
import { CATATAN_TAGIHAN, susunPesanCek } from "../_shared/balasan.ts";
import { kirimKeWaCenter } from "../_shared/wa-center.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Cek yang belum dibalas WA Center selama ini dianggap kedaluwarsa (layar Tagihan juga berhenti menunggu)
const BATAS_MENUNGGU_DETIK = 120;
const MAKS_MENUNGGU_PER_AGEN = 3;
const JEDA_ANTAR_CEK_DETIK = 5;

function balas(isi: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(isi), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return balas({ error: "Token tidak ditemukan" }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (authError || !user) return balas({ error: "Token tidak valid" }, 401);

    const body = await req.json();
    const kode_produk = typeof body?.kode_produk === "string" ? body.kode_produk.trim() : "";
    const id_pelanggan = typeof body?.id_pelanggan === "string" ? body.id_pelanggan.trim() : "";
    if (!kode_produk || !id_pelanggan) {
      return balas({ error: "kode_produk dan id_pelanggan wajib diisi" }, 400);
    }
    // Masuk apa adanya ke teks perintah WA Center: tanpa batasan ini titik/baris baru bisa menyisipkan perintah lain
    if (!/^[A-Za-z0-9]{4,30}$/.test(id_pelanggan)) {
      return balas({ error: "ID pelanggan tidak valid" }, 400);
    }

    const { data: produk } = await supabase
      .from("produk")
      .select("kode_produk")
      .eq("kode_produk", kode_produk)
      .eq("tipe", "tagihan")
      .eq("aktif", true)
      .maybeSingle();
    if (!produk) return balas({ error: "Produk tagihan tidak ditemukan atau tidak aktif" }, 400);

    const { data: profil } = await supabase
      .from("profiles")
      .select("aktif")
      .eq("id", user.id)
      .single();
    if (!profil) return balas({ error: "Profil agen tidak ditemukan" }, 400);
    if (profil.aktif === false) return balas({ error: "Akun Anda dinonaktifkan, hubungi admin" }, 403);

    const pinMaster = Deno.env.get("PIN_MASTER");
    if (!pinMaster) {
      console.error("Env PIN_MASTER belum diatur");
      return balas({ error: "Konfigurasi server belum lengkap, hubungi admin" }, 500);
    }

    // Tutup cek yang sudah lewat batas supaya tidak menghalangi cek baru dan tidak salah dicocokkan webhook
    const batas = new Date(Date.now() - BATAS_MENUNGGU_DETIK * 1000).toISOString();
    await supabase
      .from("cek_tagihan")
      .update({ status: "kedaluwarsa", catatan: CATATAN_TAGIHAN.cekGagal })
      .eq("status", "menunggu")
      .lt("dibuat_pada", batas);

    const { data: menunggu } = await supabase
      .from("cek_tagihan")
      .select("id, dibuat_pada")
      .eq("agen_id", user.id)
      .eq("status", "menunggu")
      .order("dibuat_pada", { ascending: false });
    if ((menunggu?.length ?? 0) >= MAKS_MENUNGGU_PER_AGEN) {
      return balas({ error: "Masih ada cek tagihan yang diproses, tunggu sebentar ya." }, 429);
    }
    const terakhir = menunggu?.[0]?.dibuat_pada;
    if (terakhir && Date.now() - new Date(terakhir).getTime() < JEDA_ANTAR_CEK_DETIK * 1000) {
      return balas({ error: "Terlalu cepat, tunggu beberapa detik sebelum cek lagi." }, 429);
    }

    const { data: baru, error: insertError } = await supabase
      .from("cek_tagihan")
      .insert({ agen_id: user.id, kode_produk, id_pelanggan })
      .select("id")
      .single();
    if (insertError || !baru) {
      console.error("Gagal membuat cek tagihan:", insertError?.message);
      return balas({ error: "Gagal membuat cek tagihan" }, 500);
    }

    // PIN master hanya dikirim ke WA Center, tidak disimpan di tabel
    const hasilKirim = await kirimKeWaCenter(susunPesanCek(kode_produk, id_pelanggan, pinMaster));
    if (hasilKirim !== "terkirim") {
      await supabase
        .from("cek_tagihan")
        .update({ status: "gagal", catatan: CATATAN_TAGIHAN.cekGagal })
        .eq("id", baru.id)
        .eq("status", "menunggu");
      return balas({ error: "Gagal menghubungi server tagihan. Coba lagi nanti." }, 502);
    }

    return balas({ cek_id: baru.id, status: "menunggu" });
  } catch (err) {
    console.error("cek-tagihan error:", err);
    return balas({ error: "Terjadi kesalahan sistem" }, 500);
  }
});
