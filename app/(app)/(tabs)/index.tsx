import { Ionicons } from '@expo/vector-icons'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useFocusEffect, useIsFocused, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import BannerCarousel from '../../../components/BannerCarousel'
import KartuTagihan from '../../../components/KartuTagihan'
import PromoPopup from '../../../components/PromoPopup'
import Avatar from '../../../components/ui/Avatar'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import EmptyState from '../../../components/ui/EmptyState'
import HeroCard from '../../../components/ui/HeroCard'
import IconTile from '../../../components/ui/IconTile'
import Logo from '../../../components/ui/Logo'
import Screen from '../../../components/ui/Screen'
import SectionHeader from '../../../components/ui/SectionHeader'
import Skeleton from '../../../components/ui/Skeleton'
import StatusPill from '../../../components/ui/StatusPill'
import TombolKotak from '../../../components/ui/TombolKotak'
import PressScale from '../../../components/ui/PressScale'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { MOTION_UI } from '../../../lib/motion'
import TourTarget from '../../../components/tour/TourTarget'
import { IoniconName, KATEGORI_PRODUK, TAMPILAN_KATEGORI } from '../../../constants/produk'
import type { NamaIkonProduk } from '../../../components/ui/IkonProduk'
import { TUR_BERANDA } from '../../../constants/tour'
import { FontSize, PastelNama, Radius, Spacing, Font } from '../../../constants/theme'
import { BannerAktif, ambilBannerAktif, jalankanAksiBanner } from '../../../lib/banner'
import { formatRupiah } from '../../../lib/format'
import { useJumlahBelumDibaca } from '../../../lib/notifikasi'
import { sudahOnboarding } from '../../../lib/onboarding'
import { ambilProfilSaya, ProfilSaya } from '../../../lib/profil'
import { ambilSemua } from '../../../lib/ambilSemua'
import { supabase } from '../../../lib/supabase'
import { ambilPelangganTagihan, ambilProdukTagihan, JenisTagihan, kelompokkanTagihan } from '../../../lib/tagihan'
import { awalHariIniIso, formatWaktu, getStatusIkon, getStatusPastel } from '../../../lib/transaksi'
import { Theme, useStyles, useTheme } from '../../../lib/theme'
import { useTour, useTourScroll } from '../../../lib/tour/useTour'

interface RingkasanHariIni {
  total: number
  berhasil: number
  diproses: number
  gagal: number
  omset: number
}

interface TransaksiTerakhir {
  id: string
  kode_produk: string
  nomor_tujuan: string
  status: string
  saldo_sebelum: number
  saldo_sesudah: number
  dibuat_pada: string
}

const RINGKASAN_KOSONG: RingkasanHariIni = { total: 0, berhasil: 0, diproses: 0, gagal: 0, omset: 0 }

// Grid menu 4 kolom x 2 baris; kalau kategori lebih banyak, slot terakhir menjadi "Lainnya"
const SLOT_MENU = 8

// Produk tagihan (pascabayar) punya kartu sendiri, jadi tidak ikut daftar kategori prabayar
async function ambilKategoriAktif(): Promise<string[]> {
  const { data, error } = await ambilSemua((dari, sampai) =>
    supabase.from('produk').select('kategori, tipe').eq('aktif', true).order('id').range(dari, sampai),
  )
  if (error) throw new Error(error.message)
  const baris = data ?? []
  return [
    ...new Set(
      baris
        .filter((row) => row.tipe !== 'tagihan')
        .map((row) => row.kategori as string | null)
        .filter((k): k is string => !!k),
    ),
  ]
}

async function ambilTransaksiTerakhir(agenId: string) {
  const { data, error } = await supabase
    .from('transaksi')
    .select('id, kode_produk, nomor_tujuan, status, saldo_sebelum, saldo_sesudah, dibuat_pada')
    .eq('agen_id', agenId)
    .order('dibuat_pada', { ascending: false })
    .limit(3)
  if (error) throw new Error(error.message)

  const baris = (data ?? []) as TransaksiTerakhir[]
  const kode = [...new Set(baris.map((t) => t.kode_produk))]
  let nama: Record<string, string> = {}
  if (kode.length > 0) {
    const { data: produk } = await supabase.from('produk').select('kode_produk, nama').in('kode_produk', kode)
    nama = Object.fromEntries((produk ?? []).map((p) => [p.kode_produk, p.nama as string]))
  }
  return { baris, nama }
}

export default function BerandaScreen() {
  const styles = useStyles(buatStyles)
  const { colors, pastel } = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [profil, setProfil] = useState<ProfilSaya | null>(null)
  const [ringkasan, setRingkasan] = useState<RingkasanHariIni>(RINGKASAN_KOSONG)
  const [carousel, setCarousel] = useState<BannerAktif[]>([])
  const [popup, setPopup] = useState<BannerAktif[]>([])
  const [kategoriAktif, setKategoriAktif] = useState<string[] | null>(null)
  const [jenisTagihan, setJenisTagihan] = useState<JenisTagihan[]>([])
  const [belumDibayar, setBelumDibayar] = useState(0)
  const [terakhir, setTerakhir] = useState<TransaksiTerakhir[]>([])
  const [namaProduk, setNamaProduk] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [perluOnboarding, setPerluOnboarding] = useState(false)
  const sudahDiarahkan = useRef(false)
  const scrollTour = useTourScroll()
  const { mulai, mulaiOtomatis, mulaiTertunda, selesaikanTertunda } = useTour()
  const [popupTampil, setPopupTampil] = useState(false)
  const tourDicoba = useRef(false)
  const fokus = useIsFocused()

  const muat = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    setErrorMessage('')

    try {
      const profilSaya = await ambilProfilSaya()
      setProfil(profilSaya)

      const { data, error } = await supabase
        .from('transaksi')
        .select('status, saldo_sebelum, saldo_sesudah')
        .eq('agen_id', profilSaya.id)
        .gte('dibuat_pada', awalHariIniIso())

      if (error) throw new Error(`Gagal memuat ringkasan: ${error.message}`)

      const hasil = { ...RINGKASAN_KOSONG }
      for (const t of data ?? []) {
        hasil.total += 1
        if (t.status === 'berhasil') {
          hasil.berhasil += 1
          hasil.omset += Number(t.saldo_sebelum) - Number(t.saldo_sesudah)
        } else if (t.status === 'gagal') {
          hasil.gagal += 1
        } else {
          hasil.diproses += 1
        }
      }
      setRingkasan(hasil)

      // Bagian opsional: kegagalan memuatnya tidak boleh menutup seluruh Beranda
      const [banners, kategori, tagihan, pelanggan, transaksi, onboardingSelesai] = await Promise.all([
        ambilBannerAktif().catch(() => null),
        ambilKategoriAktif().catch(() => null),
        ambilProdukTagihan().catch(() => []),
        ambilPelangganTagihan(profilSaya.id).catch(() => []),
        ambilTransaksiTerakhir(profilSaya.id).catch(() => null),
        sudahOnboarding(profilSaya.id),
      ])
      setPerluOnboarding(!onboardingSelesai)
      setCarousel(banners ? banners.filter((b) => b.tampilan !== 'popup') : [])
      setPopup(banners ? banners.filter((b) => b.tampilan === 'popup') : [])
      setKategoriAktif(kategori)
      setJenisTagihan(kelompokkanTagihan(tagihan))
      // Produk yang sudah dinonaktifkan tidak ikut diingatkan
      const kodeAktif = new Set(tagihan.map((p) => p.kode_produk))
      setBelumDibayar(pelanggan.filter((p) => p.belumBulanIni && kodeAktif.has(p.kode_produk)).length)
      if (transaksi) {
        setTerakhir(transaksi.baris)
        setNamaProduk(transaksi.nama)
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Terjadi kesalahan, silakan coba lagi')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      muat()
    }, [muat]),
  )

  // Saldo & status transaksi berubah live (butuh Realtime aktif; pull-to-refresh sebagai cadangan)
  const profilId = profil?.id
  const { jumlah: notifBaru, muatUlang: muatUlangNotif } = useJumlahBelumDibaca(profilId)
  // Badge diperbarui lagi saat layar fokus (mis. kembali dari layar Notifikasi)
  useFocusEffect(
    useCallback(() => {
      muatUlangNotif()
    }, [muatUlangNotif]),
  )
  const idRealtime = useId().replace(/[^a-zA-Z0-9]/g, '')
  useEffect(() => {
    if (!profilId) return
    let channel: RealtimeChannel | null = null
    try {
      channel = supabase
        .channel(`beranda-${profilId}-${idRealtime}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${profilId}` }, () => {
          muat()
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'transaksi', filter: `agen_id=eq.${profilId}` }, () => {
          muat()
        })
        .subscribe()
    } catch (err) {
      console.warn('Realtime beranda gagal dimulai', err)
    }

    return () => {
      if (channel) void supabase.removeChannel(channel)
    }
  }, [profilId, muat, idRealtime])

  // Slide sambutan: sekali per akun. Slide menandai dirinya sendiri saat dibuka, jadi tidak berulang.
  useEffect(() => {
    if (perluOnboarding && !sudahDiarahkan.current) {
      sudahDiarahkan.current = true
      router.push('/(app)/onboarding')
    }
  }, [perluOnboarding, router])

  // Tur Coach Marks: otomatis sekali per akun (setelah slide sambutan & pop-up promo), atau saat diminta dari Panduan/Profil
  const tourSiap = fokus && !loading && !!profilId && !perluOnboarding && !popupTampil
  useEffect(() => {
    if (!tourSiap || !profilId) return
    if (mulaiTertunda) {
      // Flag dibersihkan di dalam timer: bila dibersihkan lebih awal, efek berjalan ulang dan membatalkan timer ini
      const timer = setTimeout(() => {
        selesaikanTertunda()
        mulai(TUR_BERANDA, profilId)
      }, 500)
      return () => clearTimeout(timer)
    }
    if (tourDicoba.current) return
    // Beri waktu pop-up memutuskan tampil dan animasi layar selesai. Ditandai di dalam timer: bila pop-up muncul
    // sebelum timer habis, efek dibatalkan dan boleh dicoba lagi setelah pop-up tertutup.
    const timer = setTimeout(() => {
      tourDicoba.current = true
      void mulaiOtomatis(TUR_BERANDA, profilId)
    }, 1500)
    return () => clearTimeout(timer)
  }, [tourSiap, profilId, mulaiTertunda, selesaikanTertunda, mulai, mulaiOtomatis])

  const onPressBanner = async (banner: BannerAktif) => {
    const tujuan = await jalankanAksiBanner(banner)
    if (tujuan) router.push(tujuan)
  }

  if (loading) return <BerandaSkeleton />

  if (!profil) {
    return (
      <Screen>
        <View style={[styles.atas, { paddingTop: insets.top + Spacing.md }]}>
          <Logo ukuran={34} />
        </View>
        <EmptyState
          ikon="alert-circle-outline"
          judul="Beranda belum bisa dimuat"
          keterangan={errorMessage || 'Profil tidak tersedia'}
          aksiLabel="Coba Lagi"
          onAksi={() => muat()}
        />
      </Screen>
    )
  }

  const isMaster = profil.tier === 'master'
  const tierWarna: PastelNama = isMaster ? 'butter' : 'sky'

  const kategoriTersedia = kategoriAktif
    ? KATEGORI_PRODUK.filter((k) => kategoriAktif.includes(k.value))
    : KATEGORI_PRODUK
  const perluLainnya = kategoriTersedia.length > SLOT_MENU
  const menuKategori = perluLainnya ? kategoriTersedia.slice(0, SLOT_MENU - 1) : kategoriTersedia

  return (
    <Screen>
    <ScrollView
      {...scrollTour}
      style={styles.scroll}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => muat(true)} colors={[colors.primary]} tintColor={colors.primary} />
      }
    >
      <View style={[styles.atas, { paddingTop: insets.top + Spacing.md }]}>
        {/* Tombol bantuan dipindah: Panduan tetap bisa dibuka dari kartu Panduan di bawah dan menu Profil */}
        <TourTarget id="beranda.notifikasi" radius={Radius.md}>
          <TombolKotak
            ikon="notifications-outline"
            label={notifBaru > 0 ? `Notifikasi, ${notifBaru} belum dibaca` : 'Notifikasi'}
            badge={notifBaru}
            onPress={() => router.push('/(app)/notifikasi')}
          />
        </TourTarget>
        <Avatar nama={profil.nama} fotoUrl={profil.foto_url} ukuran={40} />
        <View style={styles.headerSalam}>
          <Text style={styles.salamKecil} numberOfLines={1}>
            Selamat datang,
          </Text>
          <Text style={styles.nama} numberOfLines={1}>
            {profil.nama ?? 'Pengguna'}
          </Text>
        </View>
        <Logo ukuran={34} />
      </View>

      <Animated.View entering={FadeInDown.duration(MOTION_UI.durasiMasuk).delay(MOTION_UI.jedaBertahap)} style={styles.saldoWrap}>
        <HeroCard>
          <View style={styles.saldoBaris}>
            <View style={styles.saldoKolom}>
              <Text style={styles.saldoLabel}>Saldo Anda</Text>
              <Text style={styles.saldoValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatRupiah(profil.saldo)}
              </Text>
            </View>
            <View style={styles.tierPill}>
              <Ionicons name={isMaster ? 'ribbon' : 'person'} size={13} color={colors.onHeader} />
              <Text style={styles.tierText}>{isMaster ? 'Agen Master' : 'Agen Reguler'}</Text>
            </View>
          </View>
          <View style={styles.saldoAksi}>
            <TourTarget id="beranda.topup" radius={Radius.full} style={styles.saldoTombol}>
              <Button
                label="Top-up"
                icon="add-circle-outline"
                variant="light"
                size="sm"
                onPress={() => router.push('/(app)/topup')}
              />
            </TourTarget>
            <Button
              label="Riwayat"
              icon="receipt-outline"
              variant="glass"
              size="sm"
              style={styles.saldoTombol}
              onPress={() => router.push('/(app)/(tabs)/riwayat')}
            />
          </View>
        </HeroCard>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(MOTION_UI.durasiMasuk).delay(MOTION_UI.jedaBertahap * 2)} style={styles.body}>
        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

        {jenisTagihan.length > 0 ? (
          <TourTarget id="beranda.tagihan" radius={Radius.lg}>
            <KartuTagihan
              jenis={jenisTagihan}
              onPilih={(kategori) => router.push({ pathname: '/(app)/tagihan', params: { kategori } })}
              onSemua={() => router.push('/(app)/tagihan')}
              belumDibayar={belumDibayar}
            />
          </TourTarget>
        ) : null}

        <View>
          <SectionHeader judul="Beli Produk" />
          <TourTarget id="beranda.produk" radius={Radius.lg}>
          <Card>
            {kategoriTersedia.length === 0 ? (
              <Text style={styles.kosongText}>Belum ada produk yang tersedia.</Text>
            ) : (
              <View style={styles.menuGrid}>
                {menuKategori.map((k) => (
                  <MenuItem
                    key={k.value}
                    label={k.label}
                    ikon={TAMPILAN_KATEGORI[k.value].ikon}
                    warna={TAMPILAN_KATEGORI[k.value].warna}
                    onPress={() =>
                      router.push({ pathname: '/(app)/produk/[kategori]', params: { kategori: k.value } })
                    }
                  />
                ))}
                {perluLainnya ? (
                  <MenuItem
                    label="Lainnya"
                    ikon="apps-outline"
                    warna="rose"
                    onPress={() => router.push('/(app)/(tabs)/produk')}
                  />
                ) : null}
              </View>
            )}
          </Card>
          </TourTarget>
        </View>

        {carousel.length > 0 ? <BannerCarousel banners={carousel} onPressBanner={onPressBanner} /> : null}

        <TourTarget id="beranda.panduan" radius={Radius.lg}>
        <PressScale
          onPress={() => router.push('/(app)/panduan')}
          accessibilityRole="button"
          accessibilityLabel="Panduan AdePulsa"
        >
          <Card style={styles.panduan}>
            <IconTile ikon="book-outline" warna="sky" size={38} />
            <View style={styles.panduanTeks}>
              <Text style={styles.panduanJudul}>Panduan AdePulsa</Text>
              <Text style={styles.panduanSub}>Pelajari fitur utama, promo, dan tanya jawab</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.grey} />
          </Card>
        </PressScale>
        </TourTarget>

        <TourTarget id="beranda.transaksi" radius={Radius.lg}>
          <SectionHeader judul="Transaksi Hari Ini" />
          <View style={styles.statBaris}>
            <StatTile label="Total" nilai={ringkasan.total} warna="sky" />
            <StatTile label="Berhasil" nilai={ringkasan.berhasil} warna="mint" />
            <StatTile label="Diproses" nilai={ringkasan.diproses} warna="butter" />
            <StatTile label="Gagal" nilai={ringkasan.gagal} warna="rose" />
          </View>
          {isMaster ? (
            <Card style={styles.omsetCard}>
              <IconTile ikon="cash-outline" warna="mint" size={38} />
              <View>
                <Text style={styles.omsetLabel}>Total Omset Hari Ini</Text>
                <Text style={styles.omsetValue}>{formatRupiah(ringkasan.omset)}</Text>
              </View>
            </Card>
          ) : null}
        </TourTarget>

        <View>
          <SectionHeader
            judul="Transaksi Terakhir"
            aksiLabel={terakhir.length > 0 ? 'Lihat semua' : undefined}
            onAksi={() => router.push('/(app)/(tabs)/riwayat')}
          />
          <Card padded={false}>
            {terakhir.length === 0 ? (
              <EmptyState
                ikon="receipt-outline"
                judul="Belum ada transaksi"
                keterangan="Transaksi Anda akan tampil di sini setelah membeli produk."
              />
            ) : (
              terakhir.map((t, i) => (
                <View key={t.id} style={[styles.trxBaris, i > 0 && styles.trxGaris]}>
                  <IconTile ikon={getStatusIkon(t.status)} warna={getStatusPastel(t.status)} size={36} />
                  <View style={styles.trxTengah}>
                    <Text style={styles.trxNama} numberOfLines={1}>
                      {namaProduk[t.kode_produk] ?? t.kode_produk}
                    </Text>
                    <Text style={styles.trxSub} numberOfLines={1}>
                      {t.nomor_tujuan} · {formatWaktu(t.dibuat_pada)}
                    </Text>
                  </View>
                  <View style={styles.trxKanan}>
                    <Text style={styles.trxHarga}>{formatRupiah(t.saldo_sebelum - t.saldo_sesudah)}</Text>
                    <StatusPill status={t.status} />
                  </View>
                </View>
              ))
            )}
          </Card>
        </View>
      </Animated.View>

      <PromoPopup
        userId={profilId}
        banners={popup}
        siap={!loading && !!profilId && !perluOnboarding && fokus}
        onPressBanner={onPressBanner}
        onTopUp={() => router.push('/(app)/topup')}
        onTampilBerubah={setPopupTampil}
      />
    </ScrollView>
    </Screen>
  )
}

function MenuItem({
  label,
  ikon,
  warna,
  onPress,
}: {
  label: string
  ikon: IoniconName | NamaIkonProduk
  warna: PastelNama
  onPress: () => void
}) {
  const styles = useStyles(buatStyles)
  return (
    <PressScale
      style={styles.menuItem}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <IconTile ikon={ikon} warna={warna} size={44} />
      <Text style={styles.menuLabel} numberOfLines={2}>
        {label}
      </Text>
    </PressScale>
  )
}

function StatTile({ label, nilai, warna }: { label: string; nilai: number; warna: PastelNama }) {
  const styles = useStyles(buatStyles)
  const { pastel } = useTheme()
  return (
    <View style={[styles.stat, { backgroundColor: pastel[warna].bg }]}>
      <Text style={[styles.statValue, { color: pastel[warna].teks }]}>{nilai}</Text>
      <Text style={[styles.statLabel, { color: pastel[warna].teks }]}>{label}</Text>
    </View>
  )
}

function BerandaSkeleton() {
  const styles = useStyles(buatStyles)
  const insets = useSafeAreaInsets()
  return (
    <Screen>
      <View style={[styles.atas, { paddingTop: insets.top + Spacing.md }]}>
        <Skeleton width={42} height={42} radius={Radius.md} />
        <View style={styles.headerSalam}>
          <Skeleton width={110} height={12} />
          <Skeleton width={160} height={18} style={styles.skeletonNama} />
        </View>
      </View>
      <View style={styles.saldoWrap}>
        <Skeleton height={150} radius={Radius.xl} />
      </View>
      <View style={styles.body}>
        <Skeleton height={150} radius={Radius.lg} />
        <Skeleton height={80} radius={Radius.lg} />
      </View>
    </Screen>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingBottom: 40 },
  atas: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.xl },
  headerSalam: { flex: 1 },
  salamKecil: { fontFamily: Font.regular, color: t.colors.textSecondary, fontSize: FontSize.sm },
  nama: { color: t.colors.textPrimary, fontSize: FontSize.lg, fontFamily: Font.bold },
  panduan: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  panduanTekan: { opacity: 0.75 },
  panduanTeks: { flex: 1 },
  panduanJudul: { fontSize: FontSize.md, fontFamily: Font.bold, color: t.colors.textPrimary },
  panduanSub: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.textSecondary, marginTop: 2 },
  saldoWrap: { marginTop: Spacing.lg, marginHorizontal: Spacing.xl },
  saldoBaris: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md },
  saldoKolom: { flex: 1 },
  saldoLabel: { fontFamily: Font.regular, color: t.colors.onHeaderSoft, fontSize: FontSize.sm },
  saldoValue: { color: t.colors.onHeader, fontSize: FontSize.xxl + 6, fontFamily: Font.bold, marginTop: 2 },
  tierPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: Radius.full,
    paddingHorizontal: 11,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.20)',
  },
  tierText: { color: t.colors.onHeader, fontSize: FontSize.xs, fontFamily: Font.semibold },
  saldoAksi: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.lg },
  saldoTombol: { flex: 1 },
  body: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.lg, gap: Spacing.lg },
  errorText: { fontFamily: Font.regular, color: t.colors.error, fontSize: FontSize.sm, textAlign: 'center' },
  kosongText: { fontFamily: Font.regular, color: t.colors.textSecondary, fontSize: FontSize.sm, textAlign: 'center' },
  menuGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.md, padding: Spacing.xs },
  menuItem: { width: '25%', alignItems: 'center', gap: Spacing.xs, paddingVertical: Spacing.xs },
  menuItemTekan: { opacity: 0.6 },
  menuLabel: { fontSize: FontSize.xs, color: t.colors.textPrimary, fontFamily: Font.medium, textAlign: 'center' },
  statBaris: { flexDirection: 'row', gap: Spacing.sm },
  stat: { flex: 1, borderRadius: Radius.md, paddingVertical: Spacing.md, alignItems: 'center' },
  statValue: { fontSize: FontSize.xl, fontFamily: Font.bold },
  statLabel: { fontSize: FontSize.xs, fontFamily: Font.semibold, marginTop: 2 },
  omsetCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginTop: Spacing.md },
  omsetLabel: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
  omsetValue: { fontSize: FontSize.xl, fontFamily: Font.bold, color: t.colors.textPrimary, marginTop: 2 },
  trxBaris: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  trxGaris: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border },
  trxTengah: { flex: 1 },
  trxNama: { fontSize: FontSize.md, fontFamily: Font.semibold, color: t.colors.textPrimary },
  trxSub: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.textSecondary, marginTop: 2 },
  trxKanan: { alignItems: 'flex-end', gap: 4 },
  trxHarga: { fontSize: FontSize.sm, fontFamily: Font.bold, color: t.colors.textPrimary },
  skeletonNama: { marginTop: Spacing.sm },
})
