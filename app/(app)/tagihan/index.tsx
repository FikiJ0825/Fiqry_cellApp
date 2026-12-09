import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import IkonTagihan from '../../../components/IkonTagihan'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import EmptyState from '../../../components/ui/EmptyState'
import Input from '../../../components/ui/Input'
import Loading from '../../../components/ui/Loading'
import PinInput from '../../../components/ui/PinInput'
import ResultSheet from '../../../components/ui/ResultSheet'
import Screen from '../../../components/ui/Screen'
import { Font, FontSize, Radius, Spacing } from '../../../constants/theme'
import { formatRupiah } from '../../../lib/format'
import { panggilFungsi, PESAN_CEK_RIWAYAT } from '../../../lib/functions'
import { ambilProfilSaya, ProfilSaya } from '../../../lib/profil'
import { supabase } from '../../../lib/supabase'
import type { PelangganTagihan } from '../../../lib/riwayatTagihan'
import { ambilPelangganTagihan, ambilProdukTagihan, kelompokkanTagihan, ProdukTagihan } from '../../../lib/tagihan'
import { Theme, useStyles, useTheme } from '../../../lib/theme'

interface CekTagihan {
  id: string
  status: 'menunggu' | 'berhasil' | 'gagal' | 'dipakai' | 'kedaluwarsa'
  nominal_tagihan: number | null
  admin_provider: number | null
  admin_adepulsa: number | null
  total: number | null
  detail: string[] | null
  catatan: string | null
}

type Tahap =
  | { nama: 'pilih' }
  | { nama: 'isi' }
  | { nama: 'menunggu'; cekId: string }
  | { nama: 'hasil'; cek: CekTagihan }
  | { nama: 'gagal'; pesan: string }

type HasilBayar = { tipe: 'gagal'; pesan: string; cekUlang: boolean }

// Balasan WA Center biasanya datang dalam hitungan detik; server menutup cek yang menggantung setelah 120 detik
const JEDA_POLLING_MS = 2000
const BATAS_TUNGGU_MS = 90_000
// "Bayar lagi" diringkas supaya grid jenis tagihan tetap terlihat
const BATAS_BAYAR_LAGI = 3

function bersihkanId(value: string): string {
  return value.replace(/[^A-Za-z0-9]/g, '')
}

export default function TagihanScreen() {
  const styles = useStyles(buatStyles)
  const { pastel, colors } = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  // Diisi saat dibuka lewat pintasan: kategori = jenis tagihan, kode = satu produk
  const params = useLocalSearchParams<{ kategori?: string; kode?: string }>()
  const paramDipakai = useRef(false)

  const [daftar, setDaftar] = useState<ProdukTagihan[]>([])
  const [profil, setProfil] = useState<ProfilSaya | null>(null)
  const [punyaPin, setPunyaPin] = useState(true)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const [produk, setProduk] = useState<ProdukTagihan | null>(null)
  const [jenisId, setJenisId] = useState<string | null>(null)
  const [pelanggan, setPelanggan] = useState<PelangganTagihan[]>([])
  const [semuaPelanggan, setSemuaPelanggan] = useState(false)
  const [idPelanggan, setIdPelanggan] = useState('')
  const [tahap, setTahap] = useState<Tahap>({ nama: 'pilih' })
  const [mengirimCek, setMengirimCek] = useState(false)
  const [pin, setPin] = useState('')
  const [konfirmasiTampil, setKonfirmasiTampil] = useState(false)
  const [membayar, setMembayar] = useState(false)
  const [hasilBayar, setHasilBayar] = useState<HasilBayar | null>(null)

  const muat = useCallback(async () => {
    setLoading(true)
    setErrorMessage('')
    try {
      const [profilSaya, produkTagihan, hasilPin] = await Promise.all([
        ambilProfilSaya(),
        ambilProdukTagihan(),
        supabase.rpc('punya_pin'),
      ])
      setProfil(profilSaya)
      setDaftar(produkTagihan)
      // Riwayat hanya pelengkap: kegagalannya tidak boleh menutup pembayaran
      setPelanggan(await ambilPelangganTagihan(profilSaya.id).catch(() => []))
      setPunyaPin(hasilPin.data === true)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Terjadi kesalahan, silakan coba lagi')
    } finally {
      setLoading(false)
    }
  }, [])

  // Dimuat ulang saat kembali dari layar PIN / Top-up supaya PIN dan saldo terbaru terbaca
  useFocusEffect(
    useCallback(() => {
      muat()
    }, [muat]),
  )

  // Tunggu balasan WA Center: baca baris cek_tagihan tiap beberapa detik sampai bukan "menunggu"
  const cekIdMenunggu = tahap.nama === 'menunggu' ? tahap.cekId : null
  const mulaiMenunggu = useRef(0)
  useEffect(() => {
    if (!cekIdMenunggu) return
    mulaiMenunggu.current = Date.now()
    let batal = false

    const periksa = async () => {
      const { data } = await supabase
        .from('cek_tagihan')
        .select('id, status, nominal_tagihan, admin_provider, admin_adepulsa, total, detail, catatan')
        .eq('id', cekIdMenunggu)
        .maybeSingle()
      if (batal) return
      const cek = data as CekTagihan | null

      if (cek?.status === 'berhasil') {
        setTahap({ nama: 'hasil', cek })
      } else if (cek && cek.status !== 'menunggu') {
        setTahap({ nama: 'gagal', pesan: cek.catatan ?? 'Cek tagihan belum berhasil, coba lagi sebentar lagi.' })
      } else if (Date.now() - mulaiMenunggu.current > BATAS_TUNGGU_MS) {
        setTahap({ nama: 'gagal', pesan: 'Belum ada balasan dari server tagihan. Coba cek lagi sebentar lagi.' })
      }
    }

    const timer = setInterval(periksa, JEDA_POLLING_MS)
    periksa()
    return () => {
      batal = true
      clearInterval(timer)
    }
  }, [cekIdMenunggu])

  const kelompok = useMemo(() => kelompokkanTagihan(daftar), [daftar])

  const pilihProduk = useCallback((p: ProdukTagihan, id = '') => {
    setProduk(p)
    setIdPelanggan(id)
    setTahap({ nama: 'isi' })
  }, [])

  // Jenis dengan satu produk langsung ke isian ID pelanggan
  const pilihJenis = useCallback(
    (id: string) => {
      const jenis = kelompok.find((j) => j.id === id)
      if (!jenis) return
      if (jenis.item.length === 1) pilihProduk(jenis.item[0])
      else setJenisId(id)
    },
    [kelompok, pilihProduk],
  )

  // Pintasan dipakai sekali saja, supaya muat ulang saat fokus tidak mengembalikan pilihan lama
  useEffect(() => {
    if (paramDipakai.current || daftar.length === 0) return
    paramDipakai.current = true
    const langsung = daftar.find((p) => p.kode_produk === params.kode)
    if (langsung) pilihProduk(langsung)
    else if (params.kategori) pilihJenis(params.kategori)
  }, [daftar, params.kode, params.kategori, pilihProduk, pilihJenis])

  const idValid = /^[A-Za-z0-9]{4,30}$/.test(idPelanggan)

  const cekTagihan = async () => {
    if (!produk) return
    setMengirimCek(true)
    const respons = await panggilFungsi<{ cek_id: string }>('cek-tagihan', {
      kode_produk: produk.kode_produk,
      id_pelanggan: idPelanggan,
    })
    setMengirimCek(false)

    if (respons.error || !respons.data) {
      setTahap({ nama: 'gagal', pesan: respons.error ?? 'Cek tagihan belum berhasil, coba lagi sebentar lagi.' })
      return
    }
    setTahap({ nama: 'menunggu', cekId: respons.data.cek_id })
  }

  const bayar = async (cek: CekTagihan) => {
    if (!produk) return
    setKonfirmasiTampil(false)
    setMembayar(true)

    const respons = await panggilFungsi<{ transaksi_id: string }>('create-transaction', {
      kode_produk: produk.kode_produk,
      nomor_tujuan: idPelanggan,
      cek_tagihan_id: cek.id,
      pin,
    })

    setMembayar(false)
    setPin('')

    if (respons.error || !respons.data) {
      if (respons.kode === 'PIN_BELUM_ADA') setPunyaPin(false)
      setHasilBayar({
        tipe: 'gagal',
        pesan: respons.kode === 'JARINGAN' ? PESAN_CEK_RIWAYAT : respons.error ?? 'Pembayaran belum berhasil',
        cekUlang: respons.kode === 'cek_tidak_valid',
      })
      return
    }

    router.replace({ pathname: '/(app)/transaksi/[id]', params: { id: respons.data.transaksi_id } })
  }

  const ulangDariAwal = () => {
    setTahap({ nama: 'isi' })
    setPin('')
  }

  if (loading && daftar.length === 0) return <Loading />

  if (errorMessage || !profil) {
    return (
      <View style={styles.pusat}>
        <EmptyState
          ikon="alert-circle-outline"
          judul="Tagihan belum bisa dimuat"
          keterangan={errorMessage || 'Terjadi kesalahan, silakan coba lagi'}
          aksiLabel="Coba Lagi"
          onAksi={muat}
        />
      </View>
    )
  }

  if (daftar.length === 0) {
    return (
      <View style={styles.pusat}>
        <EmptyState ikon="receipt-outline" judul="Belum ada produk tagihan" keterangan="Produk tagihan akan tampil di sini setelah tersedia." />
      </View>
    )
  }

  const jenisProduk = kelompok.find((j) => j.item.some((p) => p.kode_produk === produk?.kode_produk))
  const jenisDibuka = kelompok.find((j) => j.id === jenisId)
  // Hanya pelanggan yang produknya masih aktif
  const bayarLagi = pelanggan.flatMap((c) => {
    const p = daftar.find((d) => d.kode_produk === c.kode_produk)
    const jenis = kelompok.find((j) => j.item.some((d) => d.kode_produk === c.kode_produk))
    return p && jenis ? [{ ...c, produk: p, jenis }] : []
  })
  const pelangganProduk = bayarLagi.filter((c) => c.kode_produk === produk?.kode_produk).slice(0, BATAS_BAYAR_LAGI)
  const cekHasil = tahap.nama === 'hasil' ? tahap.cek : null
  const total = cekHasil?.total ?? 0
  const saldoKurang = cekHasil ? profil.saldo < total : false
  const siapBayar = !!cekHasil && /^\d{6}$/.test(pin) && !saldoKurang && punyaPin && !membayar
  const biayaAdmin = cekHasil ? (cekHasil.admin_provider ?? 0) + (cekHasil.admin_adepulsa ?? 0) : 0

  return (
    <Screen>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {tahap.nama === 'pilih' ? (
            jenisDibuka ? (
              <View style={styles.kelompok}>
                <View style={styles.kelompokKepala}>
                  <Text style={styles.kelompokJudul}>{jenisDibuka.label}</Text>
                  <Pressable accessibilityRole="button" onPress={() => setJenisId(null)} hitSlop={8}>
                    <Text style={styles.ganti}>Semua jenis</Text>
                  </Pressable>
                </View>
                {jenisDibuka.item.map((p) => (
                  <Pressable
                    key={p.kode_produk}
                    accessibilityRole="button"
                    accessibilityLabel={p.nama}
                    onPress={() => pilihProduk(p)}
                  >
                    {({ pressed }) => (
                      <Card style={[styles.baris, pressed && styles.tekan]}>
                        <IkonTagihan jenis={jenisDibuka} />
                        <View style={styles.barisTeks}>
                          <Text style={styles.barisNama}>{p.nama}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                      </Card>
                    )}
                  </Pressable>
                ))}
              </View>
            ) : (
              <>
                {bayarLagi.length > 0 ? (
                  <View style={styles.kelompok}>
                    <View style={styles.kelompokKepala}>
                      <Text style={styles.kelompokJudul}>Bayar lagi</Text>
                      {bayarLagi.length > BATAS_BAYAR_LAGI ? (
                        <Pressable accessibilityRole="button" onPress={() => setSemuaPelanggan((v) => !v)} hitSlop={8}>
                          <Text style={styles.ganti}>{semuaPelanggan ? 'Ringkas' : `Semua (${bayarLagi.length})`}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {(semuaPelanggan ? bayarLagi : bayarLagi.slice(0, BATAS_BAYAR_LAGI)).map((c) => (
                      <Pressable
                        key={c.kunci}
                        accessibilityRole="button"
                        accessibilityLabel={`Bayar lagi ${c.produk.nama} ${c.nama ?? c.id_pelanggan}`}
                        onPress={() => pilihProduk(c.produk, c.id_pelanggan)}
                      >
                        {({ pressed }) => (
                          <Card style={[styles.baris, pressed && styles.tekan]}>
                            <IkonTagihan jenis={c.jenis} />
                            <View style={styles.barisTeks}>
                              <Text style={styles.barisNama} numberOfLines={1}>
                                {c.nama ?? c.id_pelanggan}
                              </Text>
                              <Text style={styles.barisKode} numberOfLines={1}>
                                {c.produk.nama} · {c.id_pelanggan}
                              </Text>
                              {c.belumBulanIni ? <Text style={styles.belum}>Belum dibayar bulan ini</Text> : null}
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                          </Card>
                        )}
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <Text style={styles.petunjuk}>Pilih jenis tagihan yang ingin dibayar.</Text>
                <View style={styles.grid}>
                  {kelompok.map((j) => (
                    <Pressable
                      key={j.id}
                      style={styles.kotakWrap}
                      accessibilityRole="button"
                      accessibilityLabel={j.label}
                      onPress={() => pilihJenis(j.id)}
                    >
                      {({ pressed }) => (
                        <Card style={[styles.kotak, pressed && styles.tekan]}>
                          <IkonTagihan jenis={j} size={48} />
                          <Text style={styles.kotakLabel} numberOfLines={2}>
                            {j.label}
                          </Text>
                        </Card>
                      )}
                    </Pressable>
                  ))}
                </View>
              </>
            )
          ) : produk ? (
            <>
              <Card style={styles.ringkasan}>
                <View style={styles.produkBaris}>
                  {jenisProduk ? <IkonTagihan jenis={jenisProduk} size={52} /> : null}
                  <View style={styles.barisTeks}>
                    <Text style={styles.produkNama}>{produk.nama}</Text>
                    <Text style={styles.barisKode}>{jenisProduk?.label}</Text>
                  </View>
                  {tahap.nama !== 'menunggu' ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Ganti jenis tagihan"
                      onPress={() => {
                        setTahap({ nama: 'pilih' })
                        setJenisId(null)
                        setPin('')
                      }}
                    >
                      <Text style={styles.ganti}>Ganti</Text>
                    </Pressable>
                  ) : null}
                </View>
              </Card>

              <Input
                label="ID Pelanggan"
                ikon="keypad-outline"
                value={idPelanggan}
                onChangeText={(v) => {
                  setIdPelanggan(bersihkanId(v))
                  if (tahap.nama === 'hasil' || tahap.nama === 'gagal') setTahap({ nama: 'isi' })
                }}
                placeholder="Masukkan ID / nomor pelanggan"
                keyboardType={produk.kategori === 'cicilan' ? 'default' : 'number-pad'}
                autoCapitalize="none"
                maxLength={30}
                editable={tahap.nama !== 'menunggu' && !membayar}
                wadah={styles.field}
              />

              {tahap.nama === 'isi' && idPelanggan === '' && pelangganProduk.length > 0 ? (
                <View style={styles.kelompok}>
                  <Text style={styles.petunjuk}>Pelanggan sebelumnya</Text>
                  {pelangganProduk.map((c) => (
                    <Pressable
                      key={c.kunci}
                      accessibilityRole="button"
                      accessibilityLabel={`Pakai ID ${c.id_pelanggan}`}
                      onPress={() => setIdPelanggan(c.id_pelanggan)}
                    >
                      {({ pressed }) => (
                        <Card style={[styles.baris, pressed && styles.tekan]}>
                          <View style={styles.barisTeks}>
                            <Text style={styles.barisNama} numberOfLines={1}>
                              {c.nama ?? c.id_pelanggan}
                            </Text>
                            <Text style={styles.barisKode}>{c.id_pelanggan}</Text>
                          </View>
                          <Ionicons name="arrow-up-circle-outline" size={20} color={colors.primary} />
                        </Card>
                      )}
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {tahap.nama === 'menunggu' ? (
                <Card style={styles.status}>
                  <ActivityIndicator size="large" color={colors.accent} />
                  <Text style={styles.statusJudul}>Mengecek tagihan…</Text>
                  <Text style={styles.statusIsi}>Mohon tunggu sebentar, biasanya hanya beberapa detik.</Text>
                </Card>
              ) : null}

              {tahap.nama === 'gagal' ? (
                <View style={styles.peringatan}>
                  <Ionicons name="alert-circle" size={20} color={pastel.rose.fg} />
                  <Text style={styles.peringatanTeks}>{tahap.pesan}</Text>
                </View>
              ) : null}

              {cekHasil ? (
                <>
                  <Card style={styles.rincianKartu}>
                    <Text style={styles.rincianJudul}>Rincian tagihan</Text>
                    {(cekHasil.detail ?? []).map((d, i) => (
                      <BarisRincian key={`${i}-${d}`} label={i === 0 ? 'Pelanggan' : i === 1 ? 'Keterangan' : 'Info'} nilai={d} />
                    ))}
                    <BarisRincian label="ID Pelanggan" nilai={idPelanggan} />
                    <BarisRincian label="Tagihan" nilai={formatRupiah(cekHasil.nominal_tagihan ?? 0)} />
                    <BarisRincian label="Biaya admin" nilai={formatRupiah(biayaAdmin)} />
                    <View style={styles.totalKotak}>
                      <Text style={styles.totalLabel}>Total bayar</Text>
                      <Text style={styles.totalBesar}>{formatRupiah(total)}</Text>
                    </View>
                    <BarisRincian label="Saldo Anda" nilai={formatRupiah(profil.saldo)} merah={saldoKurang} />
                  </Card>

                  {saldoKurang ? (
                    <View style={styles.peringatan}>
                      <Ionicons name="alert-circle" size={20} color={pastel.rose.fg} />
                      <Text style={styles.peringatanTeks}>Saldo tidak mencukupi untuk membayar tagihan ini.</Text>
                      <Button label="Top-up" size="sm" icon="add-circle-outline" onPress={() => router.push('/(app)/topup')} />
                    </View>
                  ) : null}

                  {punyaPin ? (
                    <PinInput label="PIN Transaksi" value={pin} onChange={setPin} editable={!membayar} />
                  ) : (
                    <View style={styles.peringatan}>
                      <Ionicons name="lock-closed" size={20} color={pastel.rose.fg} />
                      <Text style={styles.peringatanTeks}>Buat PIN transaksi dulu sebelum bisa membayar.</Text>
                      <Button label="Buat PIN" size="sm" onPress={() => router.push('/(app)/pin')} />
                    </View>
                  )}
                </>
              ) : null}
            </>
          ) : null}
        </ScrollView>

        {produk && tahap.nama !== 'pilih' ? (
          <View style={[styles.barBawah, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
            {cekHasil ? (
              <Button
                label="Bayar Sekarang"
                icon="cash-outline"
                onPress={() => setKonfirmasiTampil(true)}
                disabled={!siapBayar}
                loading={membayar}
                style={styles.submit}
              />
            ) : (
              <Button
                label="Cek Tagihan"
                icon="search-outline"
                onPress={cekTagihan}
                disabled={!idValid || tahap.nama === 'menunggu' || mengirimCek}
                loading={mengirimCek || tahap.nama === 'menunggu'}
                style={styles.submit}
              />
            )}
          </View>
        ) : null}

        <ResultSheet
          visible={konfirmasiTampil && !!cekHasil}
          ikon="cash-outline"
          warna="rose"
          judul="Konfirmasi pembayaran"
          pesan="Pastikan ID pelanggan dan jumlah tagihan sudah benar."
          aksi={{ label: 'Bayar Sekarang', onPress: () => cekHasil && bayar(cekHasil) }}
          aksiKedua={{ label: 'Batal', onPress: () => setKonfirmasiTampil(false) }}
          onTutup={() => setKonfirmasiTampil(false)}
        >
          <Card padded style={styles.rincianSheet}>
            <BarisRincian label="Tagihan" nilai={produk?.nama ?? ''} />
            <BarisRincian label="ID Pelanggan" nilai={idPelanggan} />
            <BarisRincian label="Total bayar" nilai={formatRupiah(total)} tebal />
          </Card>
        </ResultSheet>

        <ResultSheet
          visible={hasilBayar !== null}
          ikon="close-circle-outline"
          warna="rose"
          judul="Pembayaran belum berhasil"
          pesan={hasilBayar?.pesan}
          aksi={{
            label: hasilBayar?.cekUlang ? 'Cek Ulang' : 'Mengerti',
            onPress: () => {
              if (hasilBayar?.cekUlang) ulangDariAwal()
              setHasilBayar(null)
            },
          }}
          onTutup={() => setHasilBayar(null)}
        />
      </KeyboardAvoidingView>
    </Screen>
  )
}

function BarisRincian({ label, nilai, tebal = false, merah = false }: { label: string; nilai: string; tebal?: boolean; merah?: boolean }) {
  const styles = useStyles(buatStyles)
  return (
    <View style={styles.rincian}>
      <Text style={styles.rincianLabel}>{label}</Text>
      <Text style={[styles.rincianNilai, tebal && styles.rincianTebal, merah && styles.rincianMerah]} numberOfLines={2}>
        {nilai}
      </Text>
    </View>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  flex: { flex: 1 },
  pusat: { flex: 1, justifyContent: 'center', backgroundColor: t.colors.background },
  content: { padding: Spacing.xl, paddingBottom: Spacing.xl, gap: Spacing.lg },
  petunjuk: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
  kelompok: { gap: Spacing.sm },
  kelompokJudul: { fontFamily: Font.semibold, fontSize: FontSize.md, color: t.colors.textPrimary },
  kelompokKepala: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  baris: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  tekan: { opacity: 0.75 },
  barisTeks: { flex: 1 },
  barisNama: { fontFamily: Font.semibold, fontSize: FontSize.md, color: t.colors.textPrimary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  kotakWrap: { width: '30.5%' },
  belum: { fontFamily: Font.semibold, fontSize: FontSize.xs, color: t.pastel.butter.teks, marginTop: 2 },
  kotak: { alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.xs },
  kotakLabel: { fontFamily: Font.semibold, fontSize: FontSize.sm, color: t.colors.textPrimary, textAlign: 'center' },
  barisKode: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.textSecondary, marginTop: 2 },
  ringkasan: { gap: Spacing.sm },
  produkBaris: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  produkNama: { fontSize: FontSize.lg, fontFamily: Font.bold, color: t.colors.textPrimary },
  ganti: { fontFamily: Font.semibold, fontSize: FontSize.sm, color: t.colors.primary },
  field: { marginTop: Spacing.xs },
  status: { alignItems: 'center', gap: Spacing.sm },
  statusJudul: { fontFamily: Font.semibold, fontSize: FontSize.md, color: t.colors.textPrimary },
  statusIsi: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary, textAlign: 'center' },
  rincianKartu: { gap: Spacing.sm },
  rincianJudul: { fontFamily: Font.bold, fontSize: FontSize.md, color: t.colors.textPrimary },
  totalKotak: {
    backgroundColor: t.colors.primaryLight,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    marginVertical: Spacing.xs,
  },
  totalLabel: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
  totalBesar: { fontFamily: Font.bold, fontSize: FontSize.xxl + 2, color: t.colors.primaryDark, marginTop: 2 },
  rincian: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.lg },
  rincianLabel: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
  rincianNilai: { flexShrink: 1, fontSize: FontSize.md, fontFamily: Font.semibold, color: t.colors.textPrimary, textAlign: 'right' },
  rincianTebal: { fontSize: FontSize.lg, fontFamily: Font.bold, color: t.colors.primaryDark },
  rincianMerah: { color: t.colors.error },
  rincianSheet: { gap: Spacing.sm, backgroundColor: t.colors.background },
  peringatan: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    backgroundColor: t.pastel.rose.bg,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  peringatanTeks: { flex: 1, minWidth: 140, fontSize: FontSize.sm, color: t.pastel.rose.teks, fontFamily: Font.semibold },
  barBawah: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.xl, paddingTop: Spacing.md },
  submit: { flex: 1 },
})
