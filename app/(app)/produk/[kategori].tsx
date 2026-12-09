import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import JenisChips from '../../../components/JenisChips'
import OperatorTabs from '../../../components/OperatorTabs'
import ProdukBaris from '../../../components/ProdukBaris'
import EmptyState from '../../../components/ui/EmptyState'
import Input from '../../../components/ui/Input'
import Skeleton from '../../../components/ui/Skeleton'
import { kelompokkanPerOperator, OPERATOR_LAINNYA } from '../../../constants/operator'
import { getKategoriLabel } from '../../../constants/produk'
import { Radius, Spacing } from '../../../constants/theme'
import { ambilProfilSaya, hargaNormalUntukTier, hargaUntukTier } from '../../../lib/profil'
import { ambilSemua } from '../../../lib/ambilSemua'
import { supabase } from '../../../lib/supabase'
import { Theme, useStyles, useTheme } from '../../../lib/theme'
import { useJarakBawah } from '../../../lib/useJarakBawah'

interface ProdukRow {
  kode_produk: string
  nama: string
  harga_jual_biasa: number
  harga_jual_master: number
  harga_normal_biasa: number | null
  harga_normal_master: number | null
}

export default function ProdukPerKategoriScreen() {
  const styles = useStyles(buatStyles)
  const jarakBawah = useJarakBawah(40)
  const { colors } = useTheme()
  const router = useRouter()
  const { kategori } = useLocalSearchParams<{ kategori: string }>()
  const [produk, setProduk] = useState<ProdukRow[]>([])
  const [tier, setTier] = useState<string | null>(null)
  const [cari, setCari] = useState('')
  const [operatorTerpilih, setOperatorTerpilih] = useState<string | null>(null)
  const [jenisTerpilih, setJenisTerpilih] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const muat = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      setErrorMessage('')

      try {
        const [profil, hasil] = await Promise.all([
          ambilProfilSaya(),
          ambilSemua((dari, sampai) =>
            supabase
              .from('produk')
              .select('kode_produk, nama, harga_jual_biasa, harga_jual_master, harga_normal_biasa, harga_normal_master')
              .eq('aktif', true)
              .eq('tipe', 'prabayar')
              .eq('kategori', kategori)
              .order('nama', { ascending: true })
              .order('id')
              .range(dari, sampai),
          ),
        ])

        if (hasil.error) throw new Error(`Gagal memuat produk: ${hasil.error.message}`)

        setTier(profil.tier)
        setProduk((hasil.data ?? []) as ProdukRow[])
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Terjadi kesalahan saat memuat produk')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [kategori],
  )

  useFocusEffect(
    useCallback(() => {
      muat()
    }, [muat]),
  )

  const kelompok = useMemo(() => kelompokkanPerOperator(produk, kategori), [produk, kategori])
  // Tab operator hanya berguna bila ada lebih dari satu kelompok, atau satu kelompok yang dikenali (mis. hanya DANA)
  const adaTab = kelompok.length > 1 || (kelompok.length === 1 && kelompok[0].operator.id !== OPERATOR_LAINNYA.id)
  const kelompokAktif = kelompok.find((k) => k.operator.id === operatorTerpilih) ?? kelompok[0]
  const tab = useMemo(() => kelompok.map((k) => ({ operator: k.operator, jumlah: k.item.length })), [kelompok])

  // Pilihan jenis (mis. Pulsa | Masa Aktif) hanya muncul bila operator terpilih punya lebih dari satu jenis
  const pilihanJenis = useMemo(
    () => (kelompokAktif?.jenis ?? []).map((k) => ({ id: k.jenis.id, label: k.jenis.label, jumlah: k.item.length })),
    [kelompokAktif],
  )
  const adaJenis = pilihanJenis.length > 1
  const jenisAktif = adaJenis ? (pilihanJenis.find((j) => j.id === jenisTerpilih) ?? pilihanJenis[0]) : undefined

  // Saat mencari, cari di seluruh kategori (semua operator) agar hasil tidak tersembunyi di tab lain
  const kataCari = cari.trim().toLowerCase()
  const tampil = useMemo(() => {
    if (kataCari) return produk.filter((p) => `${p.nama} ${p.kode_produk}`.toLowerCase().includes(kataCari))
    if (!kelompokAktif) return []
    if (!jenisAktif) return kelompokAktif.item
    return kelompokAktif.jenis.find((k) => k.jenis.id === jenisAktif.id)?.item ?? kelompokAktif.item
  }, [produk, kataCari, kelompokAktif, jenisAktif])

  const pilihOperator = (id: string) => {
    setOperatorTerpilih(id)
    setJenisTerpilih(null)
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: getKategoriLabel(kategori) }} />

      {loading && produk.length === 0 ? (
        <View style={styles.list}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={72} radius={Radius.lg} />
          ))}
        </View>
      ) : (
        <FlatList
          data={tampil}
          keyExtractor={(item) => item.kode_produk}
          contentContainerStyle={[styles.list, { paddingBottom: jarakBawah }]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => muat(true)} colors={[colors.primary]} tintColor={colors.primary} />
          }
          ListHeaderComponent={
            produk.length > 0 ? (
              <View style={styles.header}>
                <Input
                  ikon="search-outline"
                  value={cari}
                  onChangeText={setCari}
                  placeholder="Cari di kategori ini"
                  autoCorrect={false}
                  accessibilityLabel="Cari produk di kategori ini"
                />
                {adaTab && !kataCari && kelompokAktif ? (
                  <OperatorTabs tab={tab} terpilih={kelompokAktif.operator.id} onPilih={pilihOperator} />
                ) : null}
                {!kataCari && jenisAktif ? (
                  <JenisChips pilihan={pilihanJenis} terpilih={jenisAktif.id} onPilih={setJenisTerpilih} />
                ) : null}
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            errorMessage ? (
              <EmptyState
                ikon="alert-circle-outline"
                judul="Produk belum bisa dimuat"
                keterangan={errorMessage}
                aksiLabel="Coba Lagi"
                onAksi={() => muat()}
              />
            ) : (
              <EmptyState
                ikon="cube-outline"
                judul={cari ? 'Produk tidak ditemukan' : 'Belum ada produk'}
                keterangan={cari ? 'Coba kata kunci lain.' : 'Belum ada produk aktif di kategori ini.'}
              />
            )
          }
          renderItem={({ item }) => (
            <ProdukBaris
              nama={item.nama}
              kode={item.kode_produk}
              harga={hargaUntukTier(tier, item)}
              hargaNormal={hargaNormalUntukTier(tier, item)}
              kategori={kategori}
              onPress={() => router.push({ pathname: '/(app)/produk/beli', params: { kode: item.kode_produk } })}
            />
          )}
        />
      )}
    </View>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: t.colors.background },
  list: { padding: Spacing.xl, gap: Spacing.md, paddingBottom: 40 },
  header: { gap: Spacing.md },
})
