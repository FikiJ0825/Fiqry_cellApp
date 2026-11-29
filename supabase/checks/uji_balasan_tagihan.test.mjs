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
