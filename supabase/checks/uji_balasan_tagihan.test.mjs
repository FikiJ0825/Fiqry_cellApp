// Uji parser balasan WA Center untuk produk tagihan (pascabayar).
// Jalankan: node --test supabase/checks/uji_balasan_tagihan.test.mjs   (Node 22.6+ membaca .ts langsung)
import assert from "node:assert/strict";
import test from "node:test";
import {
  ADMIN_ADEPULSA,
  CATATAN_TAGIHAN,
  hitungTotalTagihan,
  parseBalasan,
  parseBalasanCek,
  pilihSasaran,
  susunPesanCek,
  susunPesanRequest,
} from "../functions/_shared/balasan.ts";

const BALASAN_CEK = "328420758814/LA-PINA/R1/900VA/NOV26/Rp123715/Adm4500";
const BALASAN_BAYAR =
  "REF:2FMS210Z70BD1914A87732F0BD3D2321/328420758814/LA-PINA/R1/900VA/NOV26/006882-007072/Rp123715/Adm4500 SUKSES";

test("pesan request cek dan bayar sesuai format WA Center", () => {
  assert.equal(susunPesanCek("Pln", "328420758814", "8899"), "Cek.Pln.328420758814.8899");
  assert.equal(susunPesanRequest("Pln", "328420758814", "8899", 1), "Pln.328420758814.8899");
});

test("balasan cek PLN dibaca: id, tagihan, admin, detail", () => {
  assert.deepEqual(parseBalasanCek(BALASAN_CEK), {
    id_pelanggan: "328420758814",
    nominal_tagihan: 123715,
    admin_provider: 4500,
    detail: ["LA-PINA", "R1", "900VA", "NOV26"],
  });
});

test("balasan bayar bukan balasan cek", () => {
  assert.equal(parseBalasanCek(BALASAN_BAYAR), null);
  assert.equal(parseBalasanCek("Saldo Rp.150000"), null);
  assert.equal(parseBalasanCek("S10.081234567890.SUCCESS.150000"), null);
});

test("balasan bayar REF SUKSES menjadi transaksi berhasil dengan SN = kode REF", () => {
  const hasil = parseBalasan(BALASAN_BAYAR);
  assert.equal(hasil.tipe, "berhasil");
  assert.equal(hasil.nomor_tujuan, "328420758814");
  assert.equal(hasil.sn, "2FMS210Z70BD1914A87732F0BD3D2321");
  assert.equal(hasil.kode_produk, undefined);
});

test("total bayar = tagihan + admin PLN + admin AdePulsa menurut tier", () => {
  assert.equal(ADMIN_ADEPULSA.biasa, 400);
  assert.equal(ADMIN_ADEPULSA.master, 300);
  assert.equal(hitungTotalTagihan(123715, 4500, "agen"), 128615);
  assert.equal(hitungTotalTagihan(123715, 4500, null), 128615);
  assert.equal(hitungTotalTagihan(123715, 4500, "master"), 128515);
});

test("gagal: ID pelanggan salah dan tagihan sudah terbayar memakai kalimat sendiri", () => {
  const salah = parseBalasan("ID pelanggan 328420758814 salah");
  assert.equal(salah.tipe, "gagal");
  assert.equal(salah.tagihan, "id_salah");
  assert.equal(salah.catatan, CATATAN_TAGIHAN.idSalah);
  assert.equal(salah.nomor_tujuan, "328420758814");

  const lunas = parseBalasan("Tagihan sudah terbayar");
  assert.equal(lunas.tipe, "gagal");
  assert.equal(lunas.tagihan, "sudah_bayar");
  assert.equal(lunas.catatan, CATATAN_TAGIHAN.sudahBayar);
});

test("balasan lama tetap dikenali dan tidak tertukar dengan gagal tagihan", () => {
  assert.equal(parseBalasan("TSEL10.081234567890.SUCCESS.150000").tipe, "berhasil");
  assert.equal(parseBalasan("Maaf kode PIN Anda salah. Mohon periksa").tagihan, undefined);
  assert.equal(parseBalasan("Maaf No HP Anda belum terdaftar. Transaksi tidak dapat diproses.").tagihan, undefined);
  assert.equal(parseBalasan("Saldo Rp.150000").tipe, "tidak_dikenal");
});

// Format asli JW Administrasi (nomor disamarkan): KODE.TUJUAN.Hrg=… STATUS
const SUKSES_ASLI = "S10.081200000000.Hrg=10500 SUKSES SN: 0412345678901.(Awal 100000 Akhir 89500)";

test("balasan sukses asli terbaca produk, nomor, dan SN", () => {
  const hasil = parseBalasan(SUKSES_ASLI);
  assert.equal(hasil.tipe, "berhasil");
  assert.equal(hasil.kode_produk, "S10");
  assert.equal(hasil.nomor_tujuan, "081200000000");
  assert.equal(hasil.sn, "0412345678901");
  assert.equal(parseBalasanCek(SUKSES_ASLI), null);
});

test("token PLN: SN panjang berisi garis miring tidak dikira balasan cek", () => {
  const teks =
    "PL50.14000000000.Hrg=50500 SUKSES SN: 4936-6184-5328-1937-3823/NAMA/R1M/900/33,7.(Awal 100000 Akhir 49500)";
  assert.equal(parseBalasanCek(teks), null);
  const hasil = parseBalasan(teks);
  assert.equal(hasil.kode_produk, "PL50");
  assert.equal(hasil.sn, "4936-6184-5328-1937-3823");
});

// Teks gagal masih perkiraan; ganti dengan balasan asli bila sudah ada
test("balasan gagal berformat Hrg= terbaca dan tidak membocorkan harga/saldo master", () => {
  const hasil = parseBalasan("S10.081200000000.Hrg=10500 GAGAL. Coba lagi.(Awal 100000 Akhir 100000)");
  assert.equal(hasil.tipe, "gagal");
  assert.equal(hasil.kode_produk, "S10");
  assert.equal(hasil.nomor_tujuan, "081200000000");
  assert.doesNotMatch(hasil.catatan, /10500|100000|Awal|Hrg/i);
});

test("dua pembeli bersamaan: balasan menempel ke nomornya sendiri atau tidak sama sekali", () => {
  const berjalan = [
    { id: "A", kode: "S10", tujuan: "081111111111" },
    { id: "B", kode: "S10", tujuan: "081200000000" },
  ];
  const cocok = (h) =>
    berjalan.filter((t) => (!h.kode_produk || t.kode === h.kode_produk) && (!h.nomor_tujuan || t.tujuan === h.nomor_tujuan));
  const sasaran = (teks) => {
    const h = parseBalasan(teks);
    return pilihSasaran(h, cocok(h))?.id ?? null;
  };

  assert.equal(sasaran(SUKSES_ASLI), "B");
  assert.equal(sasaran("RFM<PJI1> SN: 0432123456 H=10128 S=6848389"), null);
  assert.equal(sasaran("Maaf kode PIN Anda salah. Mohon periksa"), null);
});

test("tanpa nomor tujuan: tidak pernah dieksekusi (balasan perintah manual pemilik bisa mirip)", () => {
  assert.equal(pilihSasaran(parseBalasan("Maaf kode PIN Anda salah. Mohon periksa"), ["A"]), null);
  assert.equal(pilihSasaran(parseBalasan("RFM<PJI1> SN: 0432123456"), ["A"]), null);
  assert.equal(pilihSasaran(parseBalasan(SUKSES_ASLI), ["A", "B"]), "A");
});

// Balasan asli dari tangkapan layar chat WA Center (nomor disamarkan)
test("balasan gagal asli: nomor tujuan salah", () => {
  const hasil = parseBalasan("S50.082100000000.Hrg=50000 gagal, No tujuan salah.(Awal 52861 Akhir 102861)");
  assert.equal(hasil.tipe, "gagal");
  assert.equal(hasil.kode_produk, "S50");
  assert.equal(hasil.nomor_tujuan, "082100000000");
  assert.equal(hasil.catatan, "Nomor tujuan tidak valid atau tidak sesuai operator produk yang dipilih.");
});

test("balasan gagal asli: saldo master tidak cukup, rinciannya tidak sampai ke agen", () => {
  const hasil = parseBalasan(
    "TRX S100.082100000000 tdk diproses, saldo Anda tdk mencukupi. Sisa saldo Rp.761. silahkan hub agen anda,",
  );
  assert.equal(hasil.tipe, "gagal");
  assert.equal(hasil.kode_produk, "S100");
  assert.equal(hasil.nomor_tujuan, "082100000000");
  assert.doesNotMatch(hasil.catatan, /761|saldo/i);
});

test("jawaban atas perintah manual pemilik diabaikan atau tidak dieksekusi", () => {
  assert.equal(parseBalasan("Maaf Harga produk yg diminta tidak tersedia").tipe, "tidak_dikenal");
  assert.equal(parseBalasan("Maaf Format belum benar: cek til 2508 mohon cek ulang").tipe, "tidak_dikenal");
});
