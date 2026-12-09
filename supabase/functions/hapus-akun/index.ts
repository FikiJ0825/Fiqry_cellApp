import { createClient } from "https://esm.sh/@supabase/supabase-js@2.116.0";

// Hapus akun milik pengguna yang sedang login. Body: { password }.
// Urutan: password dicek -> RPC anonimkan_akun (syarat saldo/transaksi + pengosongan data pribadi dalam satu
// transaksi database) -> email login diganti dan akun Auth dikunci -> foto profil dihapus.
// Riwayat transaksi tetap disimpan tanpa identitas (pembukuan). Lihat migrasi 025.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function balas(isi: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(isi), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const PESAN_SYARAT: Record<string, string> = {
  SALDO_TIDAK_NOL: "Saldo harus Rp0 sebelum akun dihapus. Pakai saldo untuk transaksi, atau hubungi admin bila ada kendala dengan saldo.",
  BONUS_BELUM_SELESAI: "Bonus referral belum selesai diklaim. Selesaikan klaim bonus lebih dulu.",
  TRANSAKSI_BERJALAN: "Masih ada transaksi yang berjalan. Tunggu sampai selesai, lalu coba lagi.",
  ADMIN: "Akun admin tidak bisa dihapus lewat aplikasi.",
  SUDAH_DIHAPUS: "Akun ini sudah dihapus.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return balas({ error: "Metode tidak diizinkan" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const kunciService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const kunciAnon = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !kunciService || !kunciAnon) {
      console.error("SUPABASE_URL / SERVICE_ROLE_KEY / ANON_KEY belum tersedia");
      return balas({ error: "Konfigurasi server belum lengkap" }, 500);
    }

    const service = createClient(url, kunciService);

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return balas({ error: "Sesi tidak valid, silakan masuk kembali" }, 401);
    const { data: { user }, error: errUser } = await service.auth.getUser(token);
    if (errUser || !user || !user.email) return balas({ error: "Sesi tidak valid, silakan masuk kembali" }, 401);

    const body = await req.json().catch(() => ({}));
    const password = typeof body?.password === "string" ? body.password : "";
    if (!password) return balas({ error: "Password wajib diisi" }, 400);

    // Buktikan pemilik akun: klien terpisah supaya sesi yang sedang berjalan tidak tertimpa
    const klienPeriksa = createClient(url, kunciAnon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: errLogin } = await klienPeriksa.auth.signInWithPassword({ email: user.email, password });
    if (errLogin) return balas({ error: "Password salah", kode: "PASSWORD_SALAH" }, 403);

    const { data: foto } = await service.from("profiles").select("foto_url").eq("id", user.id).maybeSingle();

    const { data: hasil, error: errAnonim } = await service.rpc("anonimkan_akun", { p_id: user.id });
    if (errAnonim) {
      const detail = (errAnonim as { details?: string }).details ?? "";
      if (errAnonim.code === "P0001" && PESAN_SYARAT[detail]) {
        return balas({ error: PESAN_SYARAT[detail], kode: detail }, 409);
      }
      console.error("anonimkan_akun gagal:", errAnonim.message);
      return balas({ error: "Gagal menghapus akun, coba lagi" }, 500);
    }

    // Data pribadi sudah kosong. Kunci akun Auth: email diganti, password diacak, login diblokir.
    const emailBaru = (hasil as { email_baru: string }).email_baru;
    const { error: errAuth } = await service.auth.admin.updateUserById(user.id, {
      email: emailBaru,
      email_confirm: true,
      password: crypto.randomUUID() + crypto.randomUUID(),
      ban_duration: "876000h",
      user_metadata: {},
    });
    if (errAuth) {
      // Profil sudah teranonimkan dan nomor_wa kosong, jadi login lewat aplikasi sudah tidak mungkin
      console.error(`HAPUS AKUN: kunci Auth gagal untuk ${user.id}:`, errAuth.message);
      return balas({ error: "Akun dihapus, tetapi penguncian sesi belum selesai. Hubungi admin bila masih bisa masuk." }, 500);
    }

    // Foto profil di bucket publik: hapus semua file di folder pemilik
    if (foto?.foto_url) {
      const { data: daftar } = await service.storage.from("avatar").list(user.id);
      const jalur = (daftar ?? []).map((f) => `${user.id}/${f.name}`);
      if (jalur.length > 0) {
        const { error: errFoto } = await service.storage.from("avatar").remove(jalur);
        if (errFoto) console.error(`Hapus foto ${user.id} gagal:`, errFoto.message);
      }
    }

    return balas({ status: "dihapus" });
  } catch (err) {
    console.error("hapus-akun error:", err);
    return balas({ error: "Terjadi kesalahan sistem" }, 500);
  }
});
