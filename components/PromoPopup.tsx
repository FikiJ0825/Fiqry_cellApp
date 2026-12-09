import { Ionicons } from '@expo/vector-icons'
import { useEffect, useRef, useState } from 'react'
import {
  Animated,
  FlatList,
  Image,
  ImageSourcePropType,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import { Radius } from '../constants/theme'
import type { BannerAktif } from '../lib/banner'
import { bawaanSudahHariIni, tandaiBawaanHariIni } from '../lib/popupBawaan'
import { Theme, useStyles, useTheme } from '../lib/theme'
import Button from './ui/Button'

// Per sesi aplikasi (memori): mulai lagi saat aplikasi dibuka ulang
let promoSudahSesiIni = false
let bawaanSudahSesiIni = false

const GAMBAR_BAWAAN = require('../assets/banner-selamat-datang.webp') as ImageSourcePropType
const RASIO_BAWAAN = 800 / 821
const RASIO_PROMO = 4 / 5
const MAKS_PROMO = 3
const LEBAR_MAKS = 340
const JARAK = 12
const TINGGI_TOMBOL = 132 // dua tombol + jarak di bawah poster

type Tahap = 'menunggu' | 'bawaan' | 'promo' | 'selesai'

interface Slide {
  kunci: string
  sumber: ImageSourcePropType
  rasio: number
  label: string
  /** Label tombol utama; null = tanpa tombol utama */
  aksiLabel: string | null
  banner: BannerAktif | null
}

interface Props {
  userId?: string
  /** Banner bertipe Pop-up yang aktif dari admin (maks 3 dipakai) */
  banners: BannerAktif[]
  /** Data Beranda sudah dimuat dan layar boleh menampilkan pop-up */
  siap: boolean
  onPressBanner: (banner: BannerAktif) => void
  /** Tombol utama pop-up bawaan */
  onTopUp: () => void
  /** Dikabari saat pop-up tampil/tertutup (dipakai Beranda agar tur tidak menimpa pop-up) */
  onTampilBerubah?: (tampil: boolean) => void
}

function labelAksi(b: BannerAktif): string | null {
  if (b.tipe_aksi === 'produk') return 'Beli'
  if (b.tipe_aksi === 'url_eksternal') return 'Lihat'
  if (b.tipe_aksi === 'tagihan') return 'Bayar Tagihan'
  return null
}

/**
 * Pop-up Beranda. Urutan: banner bawaan AdePulsa dulu, setelah ditutup baru promo dari admin (maks 3, bisa digeser).
 * Bawaan: sekali per hari bila ada promo admin; tiap aplikasi dibuka bila admin belum mengisi promo.
 * Promo admin: sekali tiap aplikasi dibuka, otomatis hilang sesuai jadwal banner.
 */
export default function PromoPopup({ userId, banners, siap, onPressBanner, onTopUp, onTampilBerubah }: Props) {
  const styles = useStyles(buatStyles)
  const { colors } = useTheme()
  const { width, height } = useWindowDimensions()
  const [tahap, setTahap] = useState<Tahap>('menunggu')
  const [halaman, setHalaman] = useState(0)
  const anim = useRef(new Animated.Value(0)).current
  const diputuskan = useRef(false)
  const promo = banners.slice(0, MAKS_PROMO)
  const adaPromoRef = useRef(false)
  adaPromoRef.current = promo.length > 0 && !promoSudahSesiIni

  const keTahapPromo = () => {
    if (adaPromoRef.current) {
      promoSudahSesiIni = true
      setHalaman(0)
      setTahap('promo')
    } else {
      setTahap('selesai')
    }
  }

  // Putuskan sekali setelah data siap: bawaan dulu atau langsung promo
  useEffect(() => {
    if (!siap || !userId || diputuskan.current) return
    diputuskan.current = true
    let aktif = true
    void (async () => {
      let tampilBawaan = false
      if (!bawaanSudahSesiIni) {
        // Tanpa promo admin: bawaan jadi pengganti, tampil tiap aplikasi dibuka. Ada promo: cukup sekali sehari.
        tampilBawaan = promo.length === 0 ? true : !(await bawaanSudahHariIni(userId))
      }
      if (!aktif) return
      if (tampilBawaan) {
        bawaanSudahSesiIni = true
        void tandaiBawaanHariIni(userId)
        setTahap('bawaan')
      } else {
        keTahapPromo()
      }
    })()
    return () => {
      aktif = false
      diputuskan.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siap, userId])

  const tampil = tahap === 'bawaan' || tahap === 'promo'

  useEffect(() => {
    onTampilBerubah?.(tampil)
  }, [tampil, onTampilBerubah])

  useEffect(() => {
    if (!tampil) {
      anim.setValue(0)
      return
    }
    anim.setValue(0)
    Animated.spring(anim, { toValue: 1, friction: 7, tension: 70, useNativeDriver: true }).start()
  }, [tahap, tampil, anim])

  const slides: Slide[] =
    tahap === 'bawaan'
      ? [
          {
            kunci: 'bawaan',
            sumber: GAMBAR_BAWAAN,
            rasio: RASIO_BAWAAN,
            label: 'Selamat datang di AdePulsa',
            aksiLabel: 'Top-up sekarang',
            banner: null,
          },
        ]
      : promo.map((b) => ({
          kunci: b.id,
          sumber: { uri: b.gambar_url },
          rasio: RASIO_PROMO,
          label: b.judul,
          aksiLabel: labelAksi(b),
          banner: b,
        }))

  const tutup = () => {
    if (tahap === 'bawaan') keTahapPromo()
    else setTahap('selesai')
  }

  const jalankan = (slide: Slide) => {
    setTahap('selesai')
    if (slide.banner) onPressBanner(slide.banner)
    else onTopUp()
  }

  if (!tampil || slides.length === 0) return null

  // Kartu mengikuti lebar layar tapi dibatasi tinggi supaya poster + tombol selalu muat
  const rasio = slides[0].rasio
  const lebar = Math.min(width * (slides.length > 1 ? 0.8 : 0.86), LEBAR_MAKS, (height * 0.82 - TINGGI_TOMBOL) * rasio)
  const tinggiPoster = lebar / rasio
  const langkah = lebar + JARAK
  const sisi = (width - lebar) / 2

  const onGulir = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const ke = Math.max(0, Math.min(slides.length - 1, Math.round(e.nativeEvent.contentOffset.x / langkah)))
    setHalaman((lama) => (lama === ke ? lama : ke))
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={tutup} statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={tutup} accessibilityLabel="Tutup" />
        <Animated.View
          style={{
            width,
            opacity: anim,
            transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
          }}
        >
          <View style={[styles.barisTutup, { paddingRight: sisi }]}>
            <Pressable
              style={styles.tutup}
              onPress={tutup}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Tutup pop-up"
            >
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>

          <FlatList
            key={tahap}
            data={slides}
            horizontal
            keyExtractor={(s) => s.kunci}
            showsHorizontalScrollIndicator={false}
            scrollEnabled={slides.length > 1}
            snapToInterval={langkah}
            snapToAlignment="start"
            decelerationRate="fast"
            disableIntervalMomentum
            initialNumToRender={1}
            windowSize={3}
            contentContainerStyle={{ paddingHorizontal: sisi, gap: JARAK }}
            onScroll={onGulir}
            scrollEventThrottle={32}
            renderItem={({ item }) => (
              <View style={[styles.kartu, { width: lebar }]}>
                <Pressable
                  disabled={!item.aksiLabel}
                  onPress={() => jalankan(item)}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={item.label}
                >
                  <Image
                    source={item.sumber}
                    style={{ width: lebar, height: tinggiPoster, backgroundColor: colors.primaryLight }}
                    resizeMode="cover"
                  />
                </Pressable>
                <View style={styles.tombol}>
                  {item.aksiLabel ? <Button label={item.aksiLabel} onPress={() => jalankan(item)} /> : null}
                  <Button label={item.aksiLabel ? 'Nanti' : 'Tutup'} variant="soft" onPress={tutup} />
                </View>
              </View>
            )}
          />

          {slides.length > 1 ? (
            <View style={styles.titik} accessibilityLabel={`Pop-up ${halaman + 1} dari ${slides.length}`}>
              {slides.map((s, i) => (
                <View key={s.kunci} style={[styles.titikItem, i === halaman && styles.titikAktif]} />
              ))}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  )
}

const buatStyles = (t: Theme) =>
  StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(11,11,11,0.65)', alignItems: 'center', justifyContent: 'center' },
    barisTutup: { alignItems: 'flex-end', paddingBottom: 10 },
    tutup: {
      width: 38,
      height: 38,
      borderRadius: Radius.full,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    kartu: { borderRadius: Radius.xl, overflow: 'hidden', backgroundColor: t.colors.surface, ...t.shadow.float },
    tombol: { padding: 12, gap: 8 },
    titik: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 14 },
    titikItem: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)' },
    titikAktif: { width: 22, backgroundColor: t.colors.primary },
  })
