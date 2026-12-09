-- Migrasi 021: kategori baru "Paket Telpon" (produk.kategori = 'paket_telpon')
-- Keputusan pemilik 2026-12-07:
--   * Paket telepon/SMS murni pindah dari Paket Data ke Paket Telpon; paket gabungan data + telepon tetap di Paket Data.
--   * Paket telepon yang namanya tidak menyebut operator adalah Telkomsel; "Telkomsel" ditulis di namanya.
--   * Duplikat 2100 menit Rp75.000: PT75 dipertahankan, PN75 dan PT70 DINONAKTIFKAN (tidak dihapus).
--   * kode_produk dan harga tidak diubah (kode harus sama dengan JW Administrasi).
--
-- Jalankan SEKALI. Bila katalog berubah sejak skrip dibuat (atau dijalankan dua kali), blok terakhir membatalkan
-- dirinya dan tidak ada produk yang berubah. Pembatalan: supabase/checks/batalkan_katalog_021.sql
-- 55 produk dipindah, 29 nama diubah, 2 dinonaktifkan.
-- Catatan: aplikasi versi lama belum mengenal 'paket_telpon', jadi produk ini baru tampil setelah aplikasi diperbarui.

-- 1. Cadangan nilai lama. RLS aktif tanpa policy: hanya role postgres/service_role yang bisa membaca.
CREATE TABLE IF NOT EXISTS public.produk_cadangan_021 (
  id uuid PRIMARY KEY,
  kode_produk text NOT NULL,
  nama_lama text NOT NULL,
  nama_baru text NOT NULL,
  kategori_lama text NOT NULL,
  aktif_lama boolean NOT NULL,
  nonaktifkan boolean NOT NULL,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.produk_cadangan_021 ENABLE ROW LEVEL SECURITY;

INSERT INTO public.produk_cadangan_021 (id, kode_produk, nama_lama, nama_baru, kategori_lama, aktif_lama, nonaktifkan)
VALUES
  ('fecef38c-d0ba-4a4f-8052-db4115364a9a'::uuid, 'IT10', 'Paket Telpon Unlimited sesama Indosat + 30 Menit All selama 7 Hari', 'Paket Telpon Unlimited sesama Indosat + 30 Menit All selama 7 Hari', 'paket_data', true, false),
  ('0df978b9-217e-42d2-8eef-d3d74dcb579d'::uuid, 'IT15', 'Paket Telpon Unlimited sesama Indosat + 30 Menit All selama 14 Hari', 'Paket Telpon Unlimited sesama Indosat + 30 Menit All selama 14 Hari', 'paket_data', true, false),
  ('96adc1be-1cff-45a6-9684-928284132bdd'::uuid, 'IT20', 'Paket Telpon Unlimited sesama Indosat selama 30 Hari', 'Paket Telpon Unlimited sesama Indosat selama 30 Hari', 'paket_data', true, false),
  ('c2de0aa8-9bf2-4a5c-9b42-ea3c80526177'::uuid, 'IT25', 'Paket Telpon Unlimited sesama Indosat + 60 Menit All selama 30 Hari', 'Paket Telpon Unlimited sesama Indosat + 60 Menit All selama 30 Hari', 'paket_data', true, false),
  ('46c19209-2b3e-4622-ac62-51417e86f1e6'::uuid, 'IT5', 'Paket Telpon 1000 Menit sesama Indosat selama 1 Hari', 'Paket Telpon 1000 Menit sesama Indosat selama 1 Hari', 'paket_data', true, false),
  ('ecff4862-1ddf-479c-a49d-749bcb1f968c'::uuid, 'IT50', 'Paket Telpon Unlimited sesama Indosat + 250 Menit All selama 30 Hari', 'Paket Telpon Unlimited sesama Indosat + 250 Menit All selama 30 Hari', 'paket_data', true, false),
  ('24df4797-8a7d-4381-8cea-4eeea17b234d'::uuid, 'PN10', 'Paket Telpon 3 Hari 200 Menit (170 Menit sesama + 30 Menit All)', 'Paket Telpon Telkomsel 3 Hari 200 Menit (170 Menit sesama + 30 Menit All)', 'paket_data', true, false),
  ('828ecdb2-e27a-426c-bc52-c40efada5a12'::uuid, 'PN15', 'Paket Telpon 3 Hari 400 Menit (370 Menit sesama +30 Menit All)', 'Paket Telpon Telkomsel 3 Hari 400 Menit (370 Menit sesama + 30 Menit All)', 'paket_data', true, false),
  ('61bbd013-e1e8-4b1d-8ab0-faeea7893cd1'::uuid, 'PN20', 'Paket Telpon 1 Minggu 400 Menit (350 Menit sesama+ 50 Menit All)', 'Paket Telpon Telkomsel 1 Minggu 400 Menit (350 Menit sesama + 50 Menit All)', 'paket_data', true, false),
  ('9d548885-6151-41a0-b312-05e22f794432'::uuid, 'PN25', 'Paket Telpon 1 Minggu 600 Menit (500 Menit sesama+ 100 Menit All)', 'Paket Telpon Telkomsel 1 Minggu 600 Menit (500 Menit sesama + 100 Menit All)', 'paket_data', true, false),
  ('a6f413b0-d5e6-4a7c-98c2-3ee192c84265'::uuid, 'PN5', 'Paket Telpon 1 Hari ( 70 Menit sesama + 30 Menit All Operator)', 'Paket Telpon Telkomsel 1 Hari (70 Menit sesama + 30 Menit All Operator)', 'paket_data', true, false),
  ('1ea5f658-ebb6-4ff5-b197-05f1c2b5b734'::uuid, 'PN50', 'Paket Telpon 1 Bulan 1100 Menit (1000 Menit sesama+ 100 Menit All)', 'Paket Telpon Telkomsel 1 Bulan 1100 Menit (1000 Menit sesama + 100 Menit All)', 'paket_data', true, false),
  ('c8803cb6-87dc-4644-8583-acc4d3077322'::uuid, 'PN75', 'Paket Telpon 1 Bulan 2100 Menit (2000 Menit sesama+ 100 Menit All)', 'Paket Telpon Telkomsel 1 Bulan 2100 Menit (2000 Menit sesama + 100 Menit All)', 'paket_data', true, true),
  ('2b820a61-68b3-45db-a98f-6b0fe4d63357'::uuid, 'PN8', 'Paket Telpon 1 Hari 200 Menit (185 Menit sesama + 15 Menit All)', 'Paket Telpon Telkomsel 1 Hari 200 Menit (185 Menit sesama + 15 Menit All)', 'paket_data', true, false),
  ('4add8a99-7d71-4985-9333-54ceb1446c9b'::uuid, 'PS20', 'Paket SMS (20 SMS/ Hari All Operator)/1 Bulan', 'Paket SMS Telkomsel (20 SMS/ Hari All Operator)/1 Bulan', 'paket_data', true, false),
  ('1d19a17a-9923-46c8-90d2-232fbd03b719'::uuid, 'PT10', 'Paket Telpon 7 Hari 380 Menit All Operator', 'Paket Telpon Telkomsel 7 Hari 380 Menit All Operator', 'paket_data', true, false),
  ('8487c60b-e9a7-4698-9952-9c985947a25f'::uuid, 'PT100', 'Paket Telpon 1 Bulan 2500 Menit(2250 sesama +250 Menit All)', 'Paket Telpon Telkomsel 1 Bulan 2500 Menit (2250 sesama + 250 Menit All)', 'paket_data', true, false),
  ('2f879eb1-01d8-40d1-af8c-95d58097bc82'::uuid, 'PT15', 'PAKET TELPON 3 HARI 400 MENIT (370 MNIT SESAMA +30 MNIT ALL)', 'Paket Telpon Telkomsel 3 Hari 400 Menit (370 Menit sesama + 30 Menit All)', 'paket_data', false, false),
  ('ac82fc23-3008-4c48-b3bc-7c56620b51c6'::uuid, 'PT20', 'Paket Telpon 1 Minggu 200 - 400 Menit (350 Menit sesama+ 50 Menit All)', 'Paket Telpon Telkomsel 1 Minggu 200 - 400 Menit (350 Menit sesama + 50 Menit All)', 'paket_data', true, false),
  ('617b7906-ae3c-4ba3-85ba-9544e8680984'::uuid, 'PT25', 'Paket Telpon 1 Minggu 600 Menit (550 Menit sesama+ 50 Menit All)', 'Paket Telpon Telkomsel 1 Minggu 600 Menit (550 Menit sesama + 50 Menit All)', 'paket_data', true, false),
  ('95df3bfd-f10d-4078-b95e-fb9b74a20b45'::uuid, 'PT45', 'Paket Telpon 15 Hari 1300 Menit (1200 Menit sesama + 100 Menit All)', 'Paket Telpon Telkomsel 15 Hari 1300 Menit (1200 Menit sesama + 100 Menit All)', 'paket_data', true, false),
  ('b6b43faa-f2d8-4e1b-8de3-dab4db9587ac'::uuid, 'PT5', 'Paket Telpon 1 Hari 100 Menit (80 Menit sesama + 20 All)', 'Paket Telpon Telkomsel 1 Hari 100 Menit (80 Menit sesama + 20 All)', 'paket_data', true, false),
  ('747055e5-80db-4ff6-b33a-1c3d45ad8a54'::uuid, 'PT50', 'Paket Telpon 1 Bulan 850 Menit', 'Paket Telpon Telkomsel 1 Bulan 850 Menit', 'paket_data', true, false),
  ('7f88c918-8e41-46a8-ace3-41d50fab8f1e'::uuid, 'PT70', 'Paket Telpon 1 Bulan 2100 Menit (2000 Menit sesama + 100 Menit All)', 'Paket Telpon Telkomsel 1 Bulan 2100 Menit (2000 Menit sesama + 100 Menit All)', 'paket_data', true, true),
  ('3c5c0744-a791-44ec-9c62-2be5c714d276'::uuid, 'PT75', 'Paket Telpon 1 Bulan 2100 Menit ( 2000 Menit sesama + 100 Menit All)', 'Paket Telpon Telkomsel 1 Bulan 2100 Menit (2000 Menit sesama + 100 Menit All)', 'paket_data', true, false),
  ('5b6955b8-0575-48fa-ab6d-efd3a1ecc51d'::uuid, 'PT8', 'Paket Telpon 1 Hari 200 Menit (185 Menit sesama + 15 Menit All)', 'Paket Telpon Telkomsel 1 Hari 200 Menit (185 Menit sesama + 15 Menit All)', 'paket_data', true, false),
  ('0df7fc64-0758-47cb-9217-93bf13f2853a'::uuid, 'PTB10', 'Paket Telpon by.U 3 Hari 100 Menit', 'Paket Telpon by.U 3 Hari 100 Menit', 'paket_data', true, false),
  ('ce7cb09b-2236-493f-a144-d1beef2dfa1a'::uuid, 'PTB20', 'Paket Telpon by.U 1 Minggu 150 Menit', 'Paket Telpon by.U 1 Minggu 150 Menit', 'paket_data', true, false),
  ('150bedb8-8b5c-49ac-bb38-e817d9841570'::uuid, 'PTB5', 'Paket Telpon by.U 1 Hari 50 Menit', 'Paket Telpon by.U 1 Hari 50 Menit', 'paket_data', true, false),
  ('f18847c8-96b3-49c7-8be7-09d0a7fbfc21'::uuid, 'PTB50', 'Paket Telpon by.U 1 Bulan 300 Menit', 'Paket Telpon by.U 1 Bulan 300 Menit', 'paket_data', true, false),
  ('298b2f2b-1111-4eaa-9dcb-b615e84aaff3'::uuid, 'TM10', 'Paket Telpon 3 Hari 200 Menit (170 Menit sesama+ 30 Menit All) untuk Zona Luar', 'Paket Telpon Telkomsel 3 Hari 200 Menit (170 Menit sesama + 30 Menit All) untuk Zona Luar', 'paket_data', true, false),
  ('11fb8cff-2991-487b-8dc9-a33b6cbebb2a'::uuid, 'TM15', 'Paket Telpon 3 Hari 400 Menit (370 Menit sesama +30 Menit All) untuk Zona Luar', 'Paket Telpon Telkomsel 3 Hari 400 Menit (370 Menit sesama + 30 Menit All) untuk Zona Luar', 'paket_data', true, false),
  ('14dd2068-428e-4ef3-b338-b9afcd200414'::uuid, 'TM20', 'Paket Telpon 1 Minggu 400 Menit( 300 Menit sesama + 100 Menit All) Zona Luar', 'Paket Telpon Telkomsel 1 Minggu 400 Menit (300 Menit sesama + 100 Menit All) Zona Luar', 'paket_data', true, false),
  ('820142d9-6abb-4a0f-a3d6-d212025d3502'::uuid, 'TM25', 'Paket Telpon 1 Minggu 600 Menit( 400 Menit sesama + 200 Menit All) Zona Luar', 'Paket Telpon Telkomsel 1 Minggu 600 Menit (400 Menit sesama + 200 Menit All) Zona Luar', 'paket_data', true, false),
  ('ffcaf153-2363-4437-8b5f-d9b377ea27b1'::uuid, 'TM45', 'Paket Telpon 15 Hari 1300 Menit (1200 Menit sesama + 100 Menit All) untuk Zona Luar', 'Paket Telpon Telkomsel 15 Hari 1300 Menit (1200 Menit sesama + 100 Menit All) untuk Zona Luar', 'paket_data', true, false),
  ('fdc23cc7-0d86-4e5e-a755-b64fed373d89'::uuid, 'TM5', 'Paket Telpon 1 Hari 100 Menit (80 Menit sesama + 20 All) untuk Zona Luar', 'Paket Telpon Telkomsel 1 Hari 100 Menit (80 Menit sesama + 20 All) untuk Zona Luar', 'paket_data', true, false),
  ('24345c40-a163-4d8a-b22f-4fe2504c1174'::uuid, 'TM50', 'Paket Telpon 1 Bulan 1100 Menit( 1000 Menit sesama + 100 Menit All) Zona Luar', 'Paket Telpon Telkomsel 1 Bulan 1100 Menit (1000 Menit sesama + 100 Menit All) Zona Luar', 'paket_data', true, false),
  ('5c993551-b459-4963-8bf7-a9d3867ccf2b'::uuid, 'TM75', 'Paket Telpon 1 Bulan 2100 Menit( 2000 Menit sesama + 100 Menit All) Zona Luar', 'Paket Telpon Telkomsel 1 Bulan 2100 Menit (2000 Menit sesama + 100 Menit All) Zona Luar', 'paket_data', true, false),
  ('cfce6202-8d29-4c11-ac2c-898b1e19eeab'::uuid, 'TM8', 'Paket Telpon 1 Hari 200 Menit (185 Menit sesama + 15 Menit All) untuk Zona Luar', 'Paket Telpon Telkomsel 1 Hari 200 Menit (185 Menit sesama + 15 Menit All) untuk Zona Luar', 'paket_data', true, false),
  ('0148b799-0611-41ac-9925-384267718a90'::uuid, 'TT10', 'Paket Telpon Tri 120 Menit sesama Tri Berlaku selama Masa Aktif Kartu', 'Paket Telpon Tri 120 Menit sesama Tri Berlaku selama Masa Aktif Kartu', 'paket_data', true, false),
  ('92f2512e-6dc6-4481-b8a1-ac8adc72dc6b'::uuid, 'TT12', 'Paket Telpon Tri 375 Menit sesama Tri Berlaku 7 Hari', 'Paket Telpon Tri 375 Menit sesama Tri Berlaku 7 Hari', 'paket_data', true, false),
  ('aad72494-cbdd-4081-b3ba-5e2cedee88f9'::uuid, 'TT14', 'Paket Telpon Tri 20 Menit Operator lain selama Masa Aktif Kartu', 'Paket Telpon Tri 20 Menit Operator lain selama Masa Aktif Kartu', 'paket_data', true, false),
  ('fab92304-53b7-4503-8c4f-256e4af586f8'::uuid, 'TT15', 'Paket Telpon Tri 60 Menit All Operator selama 1 Bulan', 'Paket Telpon Tri 60 Menit All Operator selama 1 Bulan', 'paket_data', true, false),
  ('02aa96c7-f342-4aef-a497-9015a86a43d9'::uuid, 'TT25', 'Paket Telpon Tri 800 Menit sesama Tri Berlaku 30 Hari', 'Paket Telpon Tri 800 Menit sesama Tri Berlaku 30 Hari', 'paket_data', true, false),
  ('615aefe4-dcba-4e18-aecd-51d01adfc34b'::uuid, 'TT30', 'Paket Telpon Tri 150 Menit All Operator selama 1 Bulan', 'Paket Telpon Tri 150 Menit All Operator selama 1 Bulan', 'paket_data', true, false),
  ('284d4d92-f3f4-40f6-bcc1-c39c24acf369'::uuid, 'TT40', 'Paket Telpon Tri 65 Menit All Operator selama Kartu Aktif', 'Paket Telpon Tri 65 Menit All Operator selama Kartu Aktif', 'paket_data', true, false),
  ('2824dc10-78c7-40fc-970d-102a2eea02bf'::uuid, 'TT5', 'Paket Telpon Tri 20 Menit All Operator Berlaku 7 Hari', 'Paket Telpon Tri 20 Menit All Operator Berlaku 7 Hari', 'paket_data', true, false),
  ('82849da6-8681-40ba-ab6d-72661619a1cc'::uuid, 'TT50', 'Paket Telpon Tri 250 Menit All Operator selama 1 Bulan', 'Paket Telpon Tri 250 Menit All Operator selama 1 Bulan', 'paket_data', true, false),
  ('540ba524-2bd4-4e2a-a48e-9af5af61f346'::uuid, 'XT1', 'Paket Telpon XL 200 Menit sesama selama 14 Hari', 'Paket Telpon XL 200 Menit sesama selama 14 Hari', 'paket_data', true, false),
  ('645e1c02-69d0-42d7-bcfc-c0fabf4f02d0'::uuid, 'XT2', 'Paket Telpon XL 500 Menit sesama XL selama 30 Hari', 'Paket Telpon XL 500 Menit sesama XL selama 30 Hari', 'paket_data', true, false),
  ('46a2d979-3ec8-4e9b-8f3f-eb2a30d092d4'::uuid, 'XT3', 'Paket Telpon XL 200 Menit sesama XL + 400 SMS sesama selama 30 Hari', 'Paket Telpon XL 200 Menit sesama XL + 400 SMS sesama selama 30 Hari', 'paket_data', true, false),
  ('368de37e-7b58-43a0-aa78-c385a5bfa914'::uuid, 'XT4', 'Paket Telpon XL 350 Menit sesama XL + 50 Menit Operator lain selama 7 Hari', 'Paket Telpon XL 350 Menit sesama XL + 50 Menit Operator lain selama 7 Hari', 'paket_data', true, false),
  ('5866e87d-d41a-4ff7-94aa-3a15b9249150'::uuid, 'XT5', 'Paket Telpon XL 300 Menit kesemua Operator selama 30 Hari', 'Paket Telpon XL 300 Menit kesemua Operator selama 30 Hari', 'paket_data', true, false),
  ('f357d7e1-79e7-43eb-8e56-1d40f39b7f6a'::uuid, 'XT6', 'Paket Telpon XL 300 Menit kesemua Operator selama 90 Hari', 'Paket Telpon XL 300 Menit kesemua Operator selama 90 Hari', 'paket_data', true, false),
  ('a8fc81d8-ec9a-4097-9e63-b85c857c218f'::uuid, 'XT7', 'Paket Telpon XL 500 Menit kesemua Operator selama 90 Hari', 'Paket Telpon XL 500 Menit kesemua Operator selama 90 Hari', 'paket_data', true, false)
ON CONFLICT (id) DO NOTHING;

-- 2. Terapkan: semua baris harus cocok, kalau tidak batal seluruhnya
DO $$
DECLARE
  jumlah integer;
BEGIN
  UPDATE public.produk p
     SET nama = c.nama_baru,
         kategori = 'paket_telpon',
         aktif = p.aktif AND NOT c.nonaktifkan
    FROM public.produk_cadangan_021 c
   WHERE p.id = c.id
     AND p.kode_produk = c.kode_produk
     AND p.nama = c.nama_lama
     AND p.kategori = c.kategori_lama;
  GET DIAGNOSTICS jumlah = ROW_COUNT;
  IF jumlah <> 55 THEN
    RAISE EXCEPTION 'Migrasi 021 dibatalkan: % baris cocok, seharusnya 55', jumlah;
  END IF;
END $$;
