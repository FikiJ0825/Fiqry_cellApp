// Logika murni (tanpa Deno/Supabase) untuk membaca balasan WA Center (JW Administrasi) dan
// menyusun pesan request. Dipisah supaya bisa diuji dengan Node.

export type TipeBalasan = "berhasil" | "gagal" | "diproses" | "duplikat" | "tidak_dikenal";

export interface HasilBalasan {
  tipe: TipeBalasan;
  kode_produk?: string;
  nomor_tujuan?: string;
  /** Nomor seri/voucher dari provider, hanya untuk transaksi berhasil */
  sn?: string;
  /** Teks aman untuk agen. JANGAN isi dengan teks mentah: balasan JW memuat saldo & harga modal master. */
  catatan?: string;
  /** Alasan gagal khusus produk tagihan (pascabayar); dipakai webhook untuk memilih cek atau transaksi */
  tagihan?: "id_salah" | "sudah_bayar";
}

/** Batas urutan format transaksi ganda (KODE.N.TUJUAN.PIN); lewat ini transaksi digagalkan */
export const MAKS_FORMAT_KE = 5;

export const CATATAN = {
  berhasil: "Transaksi berhasil diproses.",
  diproses: "Transaksi sedang diproses, mohon ditunggu ya kak.",
  // Masalah di sisi master (PIN/nomor bot/saldo master): agen tidak perlu dan tidak boleh tahu detailnya
  internal: "Transaksi tidak dapat diproses saat ini. Silakan coba lagi nanti atau hubungi admin.",
  nomor: "Nomor tujuan tidak valid atau tidak sesuai operator produk yang dipilih.",
  gangguan: "Produk sedang mengalami gangguan. Silakan coba beberapa saat lagi.",
  gagalUmum: "Transaksi gagal diproses.",
  gandaTerlaluBanyak: "Transaksi ke nomor yang sama sudah terlalu sering hari ini. Silakan coba lagi besok.",
} as const;

/** Kalimat untuk agen pada produk tagihan; sengaja bukan salinan balasan WA Center */
export const CATATAN_TAGIHAN = {
  idSalah: "ID pelanggan tidak ditemukan. Periksa lagi nomornya ya kak.",
  sudahBayar: "Tagihan periode ini sudah lunas, tidak ada yang perlu dibayar.",
  cekGagal: "Cek tagihan belum berhasil, coba lagi sebentar lagi.",
} as const;

const BATAS_CATATAN = 200;

/**
 * Buang semua yang tidak boleh dilihat agen dari teks WA Center: harga modal (H=), saldo master (S=,
 * "Saldo Rp…", "Sisa saldo …"), nominal Rp apa pun, dan ID provider "<PJI123>".
 */
export function bersihkanTeks(teks: string): string {
  return teks
    .replace(/<[^>]*>/g, " ")
    .replace(/\(?\s*\bawal\b[^()]*?\bakhir\b\s*[\d.,]+\s*\)?/gi, " ")
    .replace(/\b(hrg|[HS])\s*=\s*[\d.,]+/gi, " ")
    .replace(/\b(sisa\s+)?saldo(\s+(saat\s+ini|anda))?\s*:?\s*(rp\.?\s*)?[\d.,]+/gi, " ")
    .replace(/\brp\.?\s*[\d.,]+/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.,;:-]+|[\s.,;:-]+$/g, "")
    .slice(0, BATAS_CATATAN);
}

const POLA_GANGGUAN = /gangguan|maintenance|offline|sedang tutup|stok\s+(kosong|habis)|kosong|tidak tersedia/i;
const POLA_NOMOR_SALAH =
  /tidak valid|invalid|salah nomor|nomor.{0,20}salah|no\.?\s*tujuan.{0,10}salah|tidak sesuai|bukan nomor|di\s?luar area|operator/i;

/** Pilih catatan gagal untuk agen dari teks sisa balasan (setelah KODE.TUJUAN.STATUS) */
function catatanGagal(sisaTeks: string): string {
  if (POLA_GANGGUAN.test(sisaTeks)) return CATATAN.gangguan;
  if (POLA_NOMOR_SALAH.test(sisaTeks)) return CATATAN.nomor;
  const bersih = bersihkanTeks(sisaTeks);
  return bersih ? bersih : CATATAN.gagalUmum;
}

// Tujuan boleh huruf+angka karena create-transaction mengizinkan ID game, bukan hanya nomor HP.
// Penanda urutan "KODE.2.TUJUAN" (transaksi ganda) dan harga modal "Hrg=…" opsional.
// Contoh asli: "S10.081234567890.Hrg=10500 SUKSES SN: 0412….(Awal … Akhir …)"
// Format lama: "TSEL10.081234567890.SUCCESS.150000", "5.2.085241.GAGAL.150000"
const POLA_STATUS =
  /^\s*(\w+)\.(?:\d{1,2}\.)?([A-Za-z0-9]+)(?:\.|\s)\s*(?:Hrg\s*=\s*[\d.,]+[\s.,]*)?(SUCCESS|SUKSES|BERHASIL|GAGAL|FAILED|FAIL|BATAL|REJECT)\b/i;
// Balasan H2H dari provider yang diteruskan JW: "RFM<PJI3290880>SN: 0432… H=10128 S=6848389"
const POLA_SN = /\bSN\s*[:=]\s*([A-Za-z0-9-]{6,})/i;
// Perkiraan format gagal H2H ("RFM<ID> … GAGAL …"); disetel ulang dari teks asli di wa_log
const POLA_GAGAL_H2H = /^\w{1,8}<[\w-]+>.*\b(GAGAL|FAILED|DITOLAK|TIDAK VALID|INVALID)\b/i;
const POLA_DUPLIKAT = /Trx ini sdh dilakukan/i;
const POLA_DUPLIKAT_AWAL = /^(\w+)\.([A-Za-z0-9]+)\s/;
const POLA_SALDO_KURANG = /TRX (\w+)\.([A-Za-z0-9]+) tdk diproses, saldo/i;
const POLA_PIN_SALAH = /kode PIN Anda salah/i;
const POLA_BELUM_TERDAFTAR = /No HP Anda belum terdaftar|Transaksi tidak dapat diproses/i;
const POLA_LUAR_AREA = /pembelian (\w+)\.([A-Za-z0-9]+) gagal diproses, No ponsel diluar area/i;
const POLA_DIPROSES = /Pembelian (\w+)\.([A-Za-z0-9]+) Transaksi sdng dlm proses/i;
// Balasan bayar tagihan sukses: "REF:2FMS…/328420758814/LA-PINA/R1/…/Rp123715/Adm4500 SUKSES"
const POLA_REF_SUKSES = /^REF:\s*([A-Za-z0-9]+)\/([A-Za-z0-9]+)\/.*\b(SUKSES|SUCCESS|BERHASIL)\s*$/is;
// Balasan gagal singkat produk tagihan; teks aslinya belum dikunci, jadi dikenali lewat kata kunci longgar
const POLA_TAGIHAN_SUDAH_BAYAR = /sudah\s*(di)?\s*(terbayar|bayar|lunas)|tagihan.{0,20}(lunas|terbayar)/i;
const POLA_ID_PELANGGAN_SALAH =
  /(?=.*\b(id|nomor|no|pelanggan)\b).*(salah|tidak\s+(ditemukan|valid|terdaftar)|invalid)/is;
const POLA_ANGKA_ID = /\b(\d{6,20})\b/;

export function parseBalasan(teks: string): HasilBalasan {
  const ref = teks.match(POLA_REF_SUKSES);
  if (ref) {
    return { tipe: "berhasil", nomor_tujuan: ref[2], sn: ref[1], catatan: CATATAN.berhasil };
  }

  const status = teks.match(POLA_STATUS);
  if (status) {
    const kode_produk = status[1];
    const nomor_tujuan = status[2];
    const kata = status[3].toUpperCase();
    if (["SUCCESS", "SUKSES", "BERHASIL"].includes(kata)) {
      return { tipe: "berhasil", kode_produk, nomor_tujuan, sn: teks.match(POLA_SN)?.[1], catatan: CATATAN.berhasil };
    }
    // Sisa setelah "KODE.TUJUAN.GAGAL": buang segmen deposit di ujung, sisanya alasan dari WA Center
    // (bersihkan dulu supaya "saldo Rp.150000" hilang utuh, baru sisa angka deposit di ujung dibuang)
    const sisa = bersihkanTeks(teks.slice(status[0].length)).replace(/[\s.,]*[\d.,]+\s*$/, "");
    return { tipe: "gagal", kode_produk, nomor_tujuan, catatan: catatanGagal(sisa) };
  }

  const sn = teks.match(POLA_SN);
  if (sn) {
    return { tipe: "berhasil", sn: sn[1], catatan: CATATAN.berhasil };
  }

  if (POLA_DUPLIKAT.test(teks)) {
    const awal = teks.match(POLA_DUPLIKAT_AWAL);
    return { tipe: "duplikat", kode_produk: awal?.[1], nomor_tujuan: awal?.[2] };
  }

  const saldoKurang = teks.match(POLA_SALDO_KURANG);
  if (saldoKurang) {
    return { tipe: "gagal", kode_produk: saldoKurang[1], nomor_tujuan: saldoKurang[2], catatan: CATATAN.internal };
  }

  if (POLA_PIN_SALAH.test(teks)) {
    return { tipe: "gagal", catatan: CATATAN.internal };
  }

  if (POLA_BELUM_TERDAFTAR.test(teks)) {
    return { tipe: "gagal", catatan: CATATAN.internal };
  }

  const luarArea = teks.match(POLA_LUAR_AREA);
  if (luarArea) {
    return { tipe: "gagal", kode_produk: luarArea[1], nomor_tujuan: luarArea[2], catatan: CATATAN.nomor };
  }

  if (POLA_GAGAL_H2H.test(teks)) {
    return { tipe: "gagal", catatan: catatanGagal(teks) };
  }

  const diproses = teks.match(POLA_DIPROSES);
  if (diproses) {
    return { tipe: "diproses", kode_produk: diproses[1], nomor_tujuan: diproses[2], catatan: CATATAN.diproses };
  }

  // Ditaruh paling akhir supaya kalimat umum ("salah", "terdaftar") tidak mengalahkan pola lain di atas
  const nomorId = teks.match(POLA_ANGKA_ID)?.[1];
  if (POLA_TAGIHAN_SUDAH_BAYAR.test(teks)) {
    return { tipe: "gagal", nomor_tujuan: nomorId, catatan: CATATAN_TAGIHAN.sudahBayar, tagihan: "sudah_bayar" };
  }
  if (POLA_ID_PELANGGAN_SALAH.test(teks)) {
    return { tipe: "gagal", nomor_tujuan: nomorId, catatan: CATATAN_TAGIHAN.idSalah, tagihan: "id_salah" };
  }

  return { tipe: "tidak_dikenal" };
}

/**
 * Pilih transaksi yang dijawab sebuah balasan. `kandidat` = transaksi berjalan yang cocok dengan isi balasan,
 * urut dari yang tertua.
 * - Balasan menyebut nomor tujuan: ambil yang tertua (FIFO).
 * - Balasan tanpa nomor tujuan: tidak pernah dieksekusi (null). SN bisa menempel ke pembeli lain, dan balasan
 *   gagal seperti "kode PIN Anda salah" juga muncul sebagai jawaban atas perintah manual pemilik di chat
 *   WA Center yang sama, jadi mengembalikan saldo berdasarkan itu bisa salah sasaran.
 * Null = biarkan transaksinya berjalan sampai dicek admin.
 */
export function pilihSasaran<T>(hasil: HasilBalasan, kandidat: T[]): T | null {
  return hasil.nomor_tujuan ? (kandidat[0] ?? null) : null;
}

// =====================
// TAGIHAN (PASCABAYAR): CEK TAGIHAN & TOTAL BAYAR
// =====================

/** Admin AdePulsa per tagihan (tidak ditampilkan terpisah ke agen) */
export const ADMIN_ADEPULSA = { biasa: 400, master: 300 } as const;

/** Total bayar = tagihan + admin penyedia (mis. PLN) + admin AdePulsa menurut tier agen */
export function hitungTotalTagihan(
  nominalTagihan: number,
  adminProvider: number,
  tier: string | null | undefined,
): number {
  const adminAdePulsa = tier === "master" ? ADMIN_ADEPULSA.master : ADMIN_ADEPULSA.biasa;
  return nominalTagihan + adminProvider + adminAdePulsa;
}

export interface HasilCekTagihan {
  id_pelanggan: string;
  nominal_tagihan: number;
  admin_provider: number;
  /** Segmen lain dari balasan (nama, tarif/daya, periode, dst.) sesuai urutan aslinya */
  detail: string[];
}

function angkaRupiah(teks: string): number {
  return Number(teks.replace(/[^\d]/g, ""));
}

/**
 * Balasan sukses "Cek.": `IDPEL/NAMA/TARIF/DAYA/PERIODE/Rp123715/Adm4500`. ID pelanggan = segmen pertama;
 * Rp dan Adm dicari per segmen (urutan segmen lain bisa beda antar jenis tagihan). Null bila bukan balasan cek
 * (termasuk balasan bayar "REF:… SUKSES" yang bentuknya mirip).
 */
export function parseBalasanCek(teks: string): HasilCekTagihan | null {
  const bersih = teks.trim();
  if (!bersih || /^REF:/i.test(bersih) || /\b(SUKSES|SUCCESS|BERHASIL|GAGAL)\s*$/i.test(bersih)) return null;

  const segmen = bersih.split("/").map((s) => s.trim()).filter(Boolean);
  if (segmen.length < 2 || !/^[A-Za-z0-9]{4,30}$/.test(segmen[0])) return null;

  let nominal: number | null = null;
  let admin = 0;
  const detail: string[] = [];
  for (const seg of segmen.slice(1)) {
    const rp = seg.match(/^Rp\.?\s*([\d.,]+)$/i);
    const adm = seg.match(/^Adm\.?\s*([\d.,]+)$/i);
    if (rp) nominal = angkaRupiah(rp[1]);
    else if (adm) admin = angkaRupiah(adm[1]);
    else detail.push(seg);
  }
  if (nominal === null || !Number.isFinite(nominal) || nominal <= 0) return null;

  return { id_pelanggan: segmen[0], nominal_tagihan: nominal, admin_provider: admin, detail };
}

/** Pesan request cek tagihan: `Cek.KODE.IDPEL.PIN` */
export function susunPesanCek(kode: string, idPelanggan: string, pin: string): string {
  return `Cek.${kode}.${idPelanggan}.${pin}`;
}

// =====================
// FORMAT REQUEST KE WA CENTER
// =====================

/** Format biasa `KODE.TUJUAN.PIN`; transaksi ganda ke-N memakai `KODE.N.TUJUAN.PIN` (N >= 2) */
export function susunPesanRequest(kode: string, tujuan: string, pin: string, ke: number): string {
  return ke <= 1 ? `${kode}.${tujuan}.${pin}` : `${kode}.${ke}.${tujuan}.${pin}`;
}

/** Versi tersamar (PIN master tidak boleh tercatat di tabel) untuk kolom transaksi.pesan_request */
export function susunPesanTersimpan(kode: string, tujuan: string, ke: number): string {
  return susunPesanRequest(kode, tujuan, "****", ke);
}

/**
 * Urutan format yang terakhir dikirim, dibaca dari pesan_request tersimpan. Tiga segmen sebelum
 * "****" = ada penanda urutan; dua segmen = format biasa (tujuan minimal 4 karakter, jadi tidak ambigu).
 */
export function formatKeDariPesan(pesanTersimpan: string | null | undefined): number {
  const cocok = pesanTersimpan?.match(/^\w+\.(\d{1,2})\.[A-Za-z0-9]{4,30}\.\*{4}$/);
  return cocok ? Number(cocok[1]) : 1;
}
