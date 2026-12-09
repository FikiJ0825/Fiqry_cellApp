import { createClient } from "https://esm.sh/@supabase/supabase-js@2.116.0";
import { hitungTotalTagihan, susunPesanRequest, susunPesanTersimpan } from "../_shared/balasan.ts";
import { periksaPin } from "../_shared/pin.ts";
import { kirimKeWaCenter } from "../_shared/wa-center.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // 1. AUTENTIKASI
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Token tidak ditemukan" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Verifikasi user dari token
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Token tidak valid" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2. AMBIL INPUT
    const body = await req.json();
    const kode_produk = typeof body?.kode_produk === "string" ? body.kode_produk.trim() : "";
    const nomor_tujuan = typeof body?.nomor_tujuan === "string" ? body.nomor_tujuan.trim() : "";
    if (!kode_produk || !nomor_tujuan) {
      return new Response(
        JSON.stringify({ error: "kode_produk dan nomor_tujuan wajib diisi" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const metode_bayar = body?.metode_bayar === "qris" ? "qris" : "saldo";

    // nomor_tujuan masuk apa adanya ke teks perintah JW Administrasi
    // ({KODE.TUJUAN}.PIN). Tanpa validasi, karakter seperti titik, kurung kurawal atau baris
    // baru bisa menyisipkan perintah lain (mis. produk gratis) ke dalam satu pesan.
    if (!/^[A-Za-z0-9]{4,30}$/.test(nomor_tujuan)) {
      return new Response(
        JSON.stringify({ error: "Nomor tujuan tidak valid" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. VALIDASI PRODUK
    const { data: produk, error: produkError } = await supabase
      .from("produk")
      .select("kode_produk, nama, tipe, harga_jual_biasa, harga_jual_master")
      .eq("kode_produk", kode_produk)
      .eq("aktif", true)
      .single();

    if (produkError || !produk) {
      return new Response(
        JSON.stringify({ error: "Produk tidak ditemukan atau tidak aktif" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Ambil tier agen untuk tentukan harga yang berlaku
    const { data: profil, error: profilError } = await supabase
      .from("profiles")
      .select("tier, aktif")
      .eq("id", user.id)
      .single();

    if (profilError || !profil) {
      return new Response(
        JSON.stringify({ error: "Profil agen tidak ditemukan" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (profil.aktif === false) {
      return new Response(
        JSON.stringify({ error: "Akun Anda dinonaktifkan, hubungi admin" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Produk tagihan (pascabayar): harga bukan dari tabel produk, tapi dari hasil cek tagihan milik agen ini
    // yang dihitung ulang di sini (klien tidak bisa menentukan nominal).
    const adalahTagihan = produk.tipe === "tagihan";
    let cekTagihanId: string | null = null;
    let hargaBerlaku: number;

    if (adalahTagihan) {
      if (metode_bayar === "qris") {
        return new Response(
          JSON.stringify({ error: "Tagihan hanya bisa dibayar dengan saldo" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const cekId = typeof body?.cek_tagihan_id === "string" ? body.cek_tagihan_id.trim() : "";
      const { data: cek } = cekId
        ? await supabase
            .from("cek_tagihan")
            .select("id, agen_id, kode_produk, id_pelanggan, status, nominal_tagihan, admin_provider, kedaluwarsa_at")
            .eq("id", cekId)
            .maybeSingle()
        : { data: null };

      const cekValid =
        cek &&
        cek.agen_id === user.id &&
        cek.status === "berhasil" &&
        cek.kode_produk === kode_produk &&
        cek.id_pelanggan === nomor_tujuan &&
        new Date(cek.kedaluwarsa_at).getTime() > Date.now();
      if (!cek || !cekValid) {
        return new Response(
          JSON.stringify({ error: "Cek tagihan tidak valid atau sudah kedaluwarsa, silakan cek ulang", kode: "cek_tidak_valid" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      hargaBerlaku = hitungTotalTagihan(
        Number(cek.nominal_tagihan),
        Number(cek.admin_provider ?? 0),
        profil.tier,
      );
      cekTagihanId = cek.id;
    } else {
      hargaBerlaku = Number(
        profil.tier === "master" ? produk.harga_jual_master : produk.harga_jual_biasa,
      );
    }

    if (!Number.isFinite(hargaBerlaku) || hargaBerlaku <= 0) {
      return new Response(
        JSON.stringify({ error: "Harga produk belum diatur, hubungi admin" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // PEMBAYARAN QRIS LANGSUNG: tanpa PIN, tanpa potong saldo. Pesanan menunggu pembayaran;
    // setelah terkonfirmasi (konfirmasi-bayar-qris) baru dikirim ke WA Center.
    if (metode_bayar === "qris") {
      const MASA_BAYAR_MENIT = 15;
      const MAKS_MENUNGGU_PER_USER = 3;

      await supabase.rpc("kedaluwarsakan_qris");

      const { count: sedangMenunggu } = await supabase
        .from("transaksi")
        .select("id", { count: "exact", head: true })
        .eq("agen_id", user.id)
        .eq("status", "menunggu_pembayaran");
      if ((sedangMenunggu ?? 0) >= MAKS_MENUNGGU_PER_USER) {
        return new Response(
          JSON.stringify({ error: "Masih ada pesanan QRIS yang belum dibayar. Bayar atau batalkan dulu." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: profilSaldo } = await supabase
        .from("profiles")
        .select("saldo")
        .eq("id", user.id)
        .single();
      const saldoSekarang = Number(profilSaldo?.saldo ?? 0);

      const kedaluwarsa_at = new Date(Date.now() + MASA_BAYAR_MENIT * 60_000).toISOString();
      const pesanTersimpan = susunPesanTersimpan(kode_produk, nomor_tujuan, 1);

      // Total bayar unik di antara pesanan yang menunggu (indeks unik di DB); coba beberapa kode unik
      for (let percobaan = 0; percobaan < 10; percobaan++) {
        const kode_unik = 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 99);
        const total_bayar = hargaBerlaku + kode_unik;

        // Lewati total bayar yang dipakai pesanan/top up QRIS mana pun (menunggu, atau dibuat dalam 1 jam
        // terakhir) supaya notifikasi pembayaran yang telat tidak salah mengonfirmasi pesanan baru (migrasi 016)
        const { data: terpakai, error: errTerpakai } = await supabase.rpc("total_bayar_terpakai", {
          p_total: total_bayar,
        });
        if (errTerpakai) {
          console.error("total_bayar_terpakai gagal:", errTerpakai.message);
          break;
        }
        if (terpakai === true) continue;

        const { data: baru, error: insertError } = await supabase
          .from("transaksi")
          .insert({
            agen_id: user.id,
            kode_produk,
            nomor_tujuan,
            status: "menunggu_pembayaran",
            metode_bayar: "qris",
            harga: hargaBerlaku,
            kode_unik,
            total_bayar,
            kedaluwarsa_at,
            pesan_request: pesanTersimpan,
            saldo_sebelum: saldoSekarang,
            saldo_sesudah: saldoSekarang,
          })
          .select("id")
          .single();

        if (!insertError && baru) {
          return new Response(
            JSON.stringify({
              transaksi_id: baru.id,
              status: "menunggu_pembayaran",
              harga: hargaBerlaku,
              kode_unik,
              total_bayar,
              kedaluwarsa_at,
            }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // 23505 = total_bayar bentrok dengan pesanan lain, coba kode unik lain
        if (insertError?.code !== "23505") {
          console.error("Gagal membuat pesanan QRIS:", insertError?.message);
          break;
        }
      }

      return new Response(
        JSON.stringify({ error: "Gagal membuat pesanan QRIS, coba lagi sebentar lagi" }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // PIN transaksi agen (6 digit) diverifikasi sebelum saldo disentuh
    const hasilPin = await periksaPin(supabase, user.id, body?.pin);
    if (!hasilPin.ok) {
      return new Response(
        JSON.stringify({ error: hasilPin.error, kode: hasilPin.kode }),
        { status: hasilPin.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // PIN master wajib ada sebelum saldo dipotong; tanpa ini pesan terkirim dengan "undefined".
    const pinMaster = Deno.env.get("PIN_MASTER");
    if (!pinMaster) {
      console.error("Env PIN_MASTER belum diatur");
      return new Response(
        JSON.stringify({ error: "Konfigurasi server belum lengkap, hubungi admin" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // CEGAH PEMBELIAN DOBEL: kalau internet putus setelah saldo terpotong, agen cenderung mengulang.
    // Pembelian yang sama persis ditolak selama masih berjalan; bila baru saja berhasil, app harus
    // mengirim ulang dengan `ulangi: true` setelah agen mengonfirmasi.
    const sejak = (menit: number) => new Date(Date.now() - menit * 60_000).toISOString();
    const { data: serupa, error: serupaError } = await supabase
      .from("transaksi")
      .select("status, dibuat_pada")
      .eq("agen_id", user.id)
      .eq("kode_produk", kode_produk)
      .eq("nomor_tujuan", nomor_tujuan)
      .in("status", ["pending", "diproses", "berhasil"])
      .gte("dibuat_pada", sejak(24 * 60));
    if (serupaError) {
      console.error("Gagal memeriksa pembelian serupa:", serupaError.message);
      return new Response(
        JSON.stringify({ error: "Terjadi kesalahan sistem, saldo tidak dipotong. Coba lagi." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (serupa?.some((t) => t.status !== "berhasil")) {
      return new Response(
        JSON.stringify({
          error: "Pembelian yang sama ke nomor ini masih diproses. Pantau di Riwayat, atau hubungi admin bila terlalu lama.",
          kode: "MASIH_DIPROSES",
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const batasBaru = Date.now() - 10 * 60_000;
    if (body?.ulangi !== true && serupa?.some((t) => new Date(t.dibuat_pada).getTime() >= batasBaru)) {
      return new Response(
        JSON.stringify({
          error: "Produk yang sama ke nomor ini baru saja berhasil. Cek Riwayat sebelum membeli lagi.",
          kode: "BARU_BERHASIL",
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Klaim cek tagihan (berhasil -> dipakai) sebelum saldo disentuh, supaya satu cek hanya membayar satu transaksi
    const lepaskanCek = async () => {
      if (cekTagihanId) {
        await supabase.from("cek_tagihan").update({ status: "berhasil" }).eq("id", cekTagihanId).eq("status", "dipakai");
      }
    };
    if (cekTagihanId) {
      const { data: klaim } = await supabase
        .from("cek_tagihan")
        .update({ status: "dipakai" })
        .eq("id", cekTagihanId)
        .eq("status", "berhasil")
        .select("id");
      if (!klaim || klaim.length === 0) {
        return new Response(
          JSON.stringify({ error: "Cek tagihan sudah dipakai atau kedaluwarsa, silakan cek ulang", kode: "cek_tidak_valid" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // 4. CEK & POTONG SALDO SECARA ATOMIC
    const { data: rpcData, error: rpcError } = await supabase.rpc("potong_saldo_atomic", {
      p_agen_id: user.id,
      p_harga: hargaBerlaku,
    });

    if (rpcError || !rpcData) {
      await lepaskanCek();
      if (rpcError) console.error("potong_saldo_atomic gagal:", rpcError.message);
      return new Response(
        JSON.stringify({ error: rpcError ? "Gagal memproses saldo, coba lagi" : "Saldo tidak mencukupi" }),
        { status: rpcError ? 500 : 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { saldo_sebelum, saldo_sesudah } = rpcData;

    // 5. BUAT BARIS TRANSAKSI
    // Format JW Administrasi: KODE.TUJUAN.PIN (tanpa kurung). PIN master hanya dikirim ke WA
    // Center; yang disimpan di DB adalah versi tersamar supaya PIN tidak tercatat di tabel.
    const pesan_request = susunPesanRequest(kode_produk, nomor_tujuan, pinMaster, 1);
    const pesan_request_tersimpan = susunPesanTersimpan(kode_produk, nomor_tujuan, 1);

    const { data: transaksi, error: transaksiError } = await supabase
      .from("transaksi")
      .insert({
        agen_id: user.id,
        kode_produk,
        nomor_tujuan,
        status: "pending",
        metode_bayar: "saldo",
        harga: hargaBerlaku,
        pesan_request: pesan_request_tersimpan,
        saldo_sebelum,
        saldo_sesudah,
        ...(cekTagihanId ? { cek_tagihan_id: cekTagihanId } : {}),
      })
      .select("id")
      .single();

    if (transaksiError || !transaksi) {
      await lepaskanCek();
      // Kalau insert transaksi gagal, refund saldo
      await supabase.rpc("refund_saldo", {
      p_agen_id: user.id,
      p_jumlah: hargaBerlaku,
    });
      return new Response(
        JSON.stringify({ error: "Gagal mencatat transaksi" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6. KIRIM PESAN KE WA CENTER (lewat wa-bridge)
    // "pasti_tidak_terkirim" = bridge menjawab error, pesan jelas tidak sampai ke WA Center,
    // aman di-refund. "tidak_pasti" = timeout / koneksi putus, pesan MUNGKIN sudah terkirim;
    // tidak di-refund otomatis supaya tidak rugi dobel, perlu cek manual oleh admin.
    const hasilKirim = await kirimKeWaCenter(pesan_request);
    const kegagalan = hasilKirim === "terkirim" ? null : hasilKirim;

    if (kegagalan) {
      let direfund = kegagalan === "pasti_tidak_terkirim";

      if (direfund) {
        // Status gagal + saldo kembali dalam satu langkah (migrasi 023)
        const { error: gagalError } = await supabase.rpc("gagalkan_transaksi", {
          p_transaksi_id: transaksi.id,
          p_catatan_admin: "Gagal mengirim ke WA Bridge (saldo dikembalikan)",
        });
        if (gagalError) {
          console.error(`REFUND GAGAL transaksi ${transaksi.id} (agen ${user.id}):`, gagalError.message);
          direfund = false;
        } else {
          await lepaskanCek();
        }
      }

      // Tidak pasti -> tetap "diproses" (bukan "gagal" tanpa refund): balasan WA Center yang datang
      // belakangan masih bisa menutupnya, dan bila admin menandai gagal, saldo dikembalikan
      // lewat selesaikan_transaksi_admin. Notifikasi "gagal, saldo dikembalikan" juga tidak menyesatkan.
      if (!direfund) {
        await supabase
          .from("transaksi")
          .update({
            status: "diproses",
            pesan_balasan_mentah: "Pengiriman ke WA Bridge tidak pasti, menunggu balasan / cek manual admin",
          })
          .eq("id", transaksi.id)
          .eq("status", "pending");
      }

      return new Response(
        JSON.stringify({
          error: direfund
            ? "Gagal menghubungi server transaksi, saldo dikembalikan. Coba lagi nanti."
            : "Transaksi sedang dicek. Pantau statusnya di Riwayat dan jangan mengulang pembelian yang sama; saldo dikembalikan bila gagal.",
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 7. RETURN SUKSES
    return new Response(
      JSON.stringify({
        transaksi_id: transaksi.id,
        status: "pending",
        pesan: "Transaksi sedang diproses",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error("create-transaction error:", err);
    return new Response(
      JSON.stringify({ error: "Terjadi kesalahan sistem" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});