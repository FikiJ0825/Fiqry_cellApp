import { createClient } from "https://esm.sh/@supabase/supabase-js@2.116.0";
import { nomorWaKeEmail, nomorWaValid, normalisasiNomorWa } from "../_shared/nomor.ts";
import { buatKodeOtp, cekBatasIp, hashOtp } from "../_shared/otp.ts";
import { kirimPesanWa } from "../_shared/wa-center.ts";

// Ganti nomor WhatsApp agen yang sedang login, dibuktikan dengan OTP ke nomor BARU.
// Dua aksi:
//   { aksi: "kirim", nomor_wa }            -> kirim kode 6 digit ke nomor baru
//   { aksi: "verifikasi", nomor_wa, otp }  -> cek kode, lalu ganti nomor_wa + email login
// Klien tidak boleh mengubah profiles.nomor_wa langsung (dikunci trigger jaga_kolom_profiles, migrasi 018).
// Email login (nomor@apppulsa.app) ikut diganti supaya nomor lama bisa dipakai mendaftar lagi.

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

const PESAN_OTP: Record<string, string> = {
  salah: "Kode verifikasi salah",
  kedaluwarsa: "Kode verifikasi kedaluwarsa. Minta kode baru",
  terlalu_banyak: "Terlalu banyak salah memasukkan kode. Minta kode baru",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return balas({ error: "Metode tidak diizinkan" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const kunciService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !kunciService) {
      console.error("SUPABASE_URL / SERVICE_ROLE_KEY belum tersedia");
      return balas({ error: "Konfigurasi server belum lengkap" }, 500);
    }

    const service = createClient(url, kunciService);

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return balas({ error: "Sesi tidak valid, silakan masuk kembali" }, 401);
    const { data: { user }, error: errUser } = await service.auth.getUser(token);
    if (errUser || !user) return balas({ error: "Sesi tidak valid, silakan masuk kembali" }, 401);

    const body = await req.json().catch(() => ({}));
    const aksi = body?.aksi;
    const nomor = normalisasiNomorWa(typeof body?.nomor_wa === "string" ? body.nomor_wa : "");
    if (!nomorWaValid(nomor)) return balas({ error: "Nomor WhatsApp tidak valid" }, 400);

    const { data: profil, error: errProfil } = await service
      .from("profiles").select("nomor_wa").eq("id", user.id).maybeSingle();
    if (errProfil || !profil) return balas({ error: "Profil tidak ditemukan" }, 404);
    if (profil.nomor_wa === nomor) return balas({ error: "Nomor baru sama dengan nomor sekarang" }, 400);

    const { data: dipakai } = await service.from("profiles").select("id").eq("nomor_wa", nomor).maybeSingle();
    if (dipakai) return balas({ error: "Nomor WhatsApp sudah dipakai akun lain" }, 409);

    if (aksi === "kirim") {
      const ditolak = await cekBatasIp(service, req);
      if (ditolak) return balas({ error: ditolak }, 429);

      const kode = buatKodeOtp();
      const hash = await hashOtp(kunciService, nomor, kode);

      const { error: errBuat } = await service.rpc("buat_otp_wa", { p_nomor: nomor, p_hash: hash });
      if (errBuat) {
        if (errBuat.code === "P0001") return balas({ error: errBuat.message }, 429);
        console.error("buat_otp_wa gagal:", errBuat.message);
        return balas({ error: "Gagal membuat kode, coba lagi" }, 500);
      }

      const hasil = await kirimPesanWa(
        nomor,
        `Kode untuk mengganti nomor akun AdePulsa Anda: *${kode}*\nBerlaku 5 menit. Abaikan pesan ini bila Anda tidak memintanya.`,
      );
      if (hasil === "pasti_tidak_terkirim") {
        await service.from("otp_wa").delete().eq("nomor_wa", nomor).eq("kode_hash", hash);
        return balas({
          error: "Layanan WhatsApp AdePulsa sedang gangguan, kode belum terkirim. Coba lagi beberapa menit lagi",
        }, 503);
      }
      return balas({ status: hasil });
    }

    if (aksi === "verifikasi") {
      const otp = typeof body?.otp === "string" ? body.otp.trim() : "";
      if (!/^\d{6}$/.test(otp)) return balas({ error: "Kode verifikasi harus 6 digit" }, 400);

      const hash = await hashOtp(kunciService, nomor, otp);
      const { data: hasilOtp, error: errOtp } = await service.rpc("periksa_otp_wa", {
        p_nomor: nomor, p_hash: hash, p_pakai: true,
      });
      if (errOtp) {
        console.error("periksa_otp_wa gagal:", errOtp.message);
        return balas({ error: "Gagal memeriksa kode verifikasi" }, 500);
      }
      if (hasilOtp !== "ok") {
        return balas({ error: PESAN_OTP[hasilOtp as string] ?? "Kode verifikasi tidak valid" }, 400);
      }

      // 1) Email login dulu: gagal di sini berarti nomor itu sudah punya akun Auth
      const emailLama = user.email ?? null;
      const emailBaru = nomorWaKeEmail(nomor);
      const { error: errEmail } = await service.auth.admin.updateUserById(user.id, {
        email: emailBaru,
        email_confirm: true,
      });
      if (errEmail) {
        const pesan = errEmail.message.toLowerCase();
        if (pesan.includes("already") || pesan.includes("registered") || pesan.includes("exists")) {
          return balas({ error: "Nomor WhatsApp sudah dipakai akun lain" }, 409);
        }
        console.error("updateUserById gagal:", errEmail.message);
        return balas({ error: "Gagal mengganti nomor, coba lagi" }, 500);
      }

      // 2) Profil. Bila gagal (mis. UNIQUE nomor_wa), kembalikan email login supaya akun tetap bisa masuk.
      const { error: errUpdate } = await service
        .from("profiles")
        .update({ nomor_wa: nomor, email_auth: emailBaru })
        .eq("id", user.id);
      if (errUpdate) {
        if (emailLama) {
          await service.auth.admin.updateUserById(user.id, { email: emailLama, email_confirm: true });
        }
        if (errUpdate.code === "23505") return balas({ error: "Nomor WhatsApp sudah dipakai akun lain" }, 409);
        console.error("Update nomor_wa gagal:", errUpdate.message);
        return balas({ error: "Gagal mengganti nomor, coba lagi" }, 500);
      }

      return balas({ status: "diganti", nomor_wa: nomor });
    }

    return balas({ error: "Aksi tidak dikenal" }, 400);
  } catch (err) {
    console.error("ganti-nomor error:", err);
    return balas({ error: "Terjadi kesalahan sistem" }, 500);
  }
});
