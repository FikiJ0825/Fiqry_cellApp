import type { RealtimeChannel } from '@supabase/supabase-js'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import Card from '../../../components/ui/Card'
import Chip from '../../../components/ui/Chip'
import EmptyState from '../../../components/ui/EmptyState'
import IconTile from '../../../components/ui/IconTile'
import Screen from '../../../components/ui/Screen'
import ScreenHeader from '../../../components/ui/ScreenHeader'
import Skeleton from '../../../components/ui/Skeleton'
import StatusPill from '../../../components/ui/StatusPill'
import { FontSize, Radius, Spacing, Font } from '../../../constants/theme'
import { formatRupiah } from '../../../lib/format'
import { ambilSemua } from '../../../lib/ambilSemua'
import { supabase } from '../../../lib/supabase'
import {
  formatWaktu,
  getStatusIkon,
  getStatusPastel,
  STATUS_TRANSAKSI,
} from '../../../lib/transaksi'
import { Theme, useStyles, useTheme } from '../../../lib/theme'

interface TransaksiRow {
  id: string
  kode_produk: string
  nomor_tujuan: string
  status: string
  saldo_sebelum: number
  saldo_sesudah: number
  dibuat_pada: string
}

const BATAS_RIWAYAT = 100

export default function RiwayatScreen() {
  const styles = useStyles(buatStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const [data, setData] = useState<TransaksiRow[]>([])
  const [namaProduk, setNamaProduk] = useState<Record<string, string>>({})
  const [statusFilter, setStatusFilter] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [userId, setUserId] = useState<string | null>(null)

  const muat = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    setErrorMessage('')

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error('Sesi tidak valid, silakan masuk kembali')
      setUserId(user.id)

      const [hasilTransaksi, hasilProduk] = await Promise.all([
        supabase
          .from('transaksi')
          .select('id, kode_produk, nomor_tujuan, status, saldo_sebelum, saldo_sesudah, dibuat_pada')
          .eq('agen_id', user.id)
          .order('dibuat_pada', { ascending: false })
          .limit(BATAS_RIWAYAT),
        ambilSemua((dari, sampai) =>
          supabase.from('produk').select('kode_produk, nama').order('id').range(dari, sampai),
        ),
      ])

      if (hasilTransaksi.error) throw new Error(`Gagal memuat riwayat: ${hasilTransaksi.error.message}`)

      setData((hasilTransaksi.data ?? []) as TransaksiRow[])
      setNamaProduk(
        Object.fromEntries((hasilProduk.data ?? []).map((p) => [p.kode_produk, p.nama as string])),
      )
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Terjadi kesalahan saat memuat riwayat')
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

  // Status berubah live saat balasan JW masuk (butuh Realtime aktif untuk tabel transaksi;
  // kalau belum aktif, tarik layar ke bawah untuk memuat ulang).
  const idRealtime = useId().replace(/[^a-zA-Z0-9]/g, '')
  useEffect(() => {
    if (!userId) return
    let channel: RealtimeChannel | null = null
    try {
      channel = supabase
        .channel(`riwayat-${userId}-${idRealtime}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'transaksi', filter: `agen_id=eq.${userId}` },
          () => {
            muat()
          },
        )
        .subscribe()
    } catch (err) {
      console.warn('Realtime riwayat gagal dimulai', err)
    }

    return () => {
      if (channel) void supabase.removeChannel(channel)
    }
  }, [userId, muat, idRealtime])

  const tampil = useMemo(
    () => (statusFilter ? data.filter((t) => t.status === statusFilter) : data),
    [data, statusFilter],
  )

  return (
    <Screen>
      <ScreenHeader judul="Riwayat" keterangan="Semua transaksi pembelian Anda" />

      <View style={styles.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Chip label="Semua" selected={statusFilter === null} onPress={() => setStatusFilter(null)} />
          {STATUS_TRANSAKSI.map((s) => (
            <Chip
              key={s.value}
              label={s.label}
              selected={statusFilter === s.value}
              onPress={() => setStatusFilter(statusFilter === s.value ? null : s.value)}
            />
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.list}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={92} radius={Radius.lg} />
          ))}
        </View>
      ) : (
        <FlatList
          data={tampil}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => muat(true)} colors={[colors.primary]} tintColor={colors.primary} />
          }
          ListEmptyComponent={
            errorMessage ? (
              <EmptyState
                ikon="alert-circle-outline"
                judul="Riwayat belum bisa dimuat"
                keterangan={errorMessage}
                aksiLabel="Coba Lagi"
                onAksi={() => muat()}
              />
            ) : (
              <EmptyState
                ikon="receipt-outline"
                judul={statusFilter ? 'Tidak ada transaksi dengan status ini' : 'Belum ada transaksi'}
                keterangan={statusFilter ? 'Coba pilih status lain.' : 'Transaksi Anda akan tampil di sini.'}
              />
            )
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push(`/(app)/transaksi/${item.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`Lihat detail transaksi ${namaProduk[item.kode_produk] ?? item.kode_produk}`}
            >
            <Card style={styles.kartu}>
              <IconTile ikon={getStatusIkon(item.status)} warna={getStatusPastel(item.status)} size={44} />
              <View style={styles.tengah}>
                <Text style={styles.nama} numberOfLines={2}>
                  {namaProduk[item.kode_produk] ?? item.kode_produk}
                </Text>
                <Text style={styles.tujuan} numberOfLines={1}>
                  {item.nomor_tujuan}
                </Text>
                <Text style={styles.waktu}>{formatWaktu(item.dibuat_pada)}</Text>
                {item.status === 'gagal' ? <Text style={styles.refund}>Saldo dikembalikan</Text> : null}
              </View>
              <View style={styles.kanan}>
                <Text style={styles.harga}>{formatRupiah(item.saldo_sebelum - item.saldo_sesudah)}</Text>
                <StatusPill status={item.status} />
              </View>
            </Card>
            </Pressable>
          )}
        />
      )}
    </Screen>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  filterWrap: { paddingTop: Spacing.md },
  chipRow: { paddingHorizontal: Spacing.xl, gap: Spacing.sm },
  list: { padding: Spacing.xl, gap: Spacing.md, paddingBottom: 40 },
  kartu: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  tengah: { flex: 1 },
  nama: { fontSize: FontSize.md, fontFamily: Font.semibold, color: t.colors.textPrimary },
  tujuan: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary, marginTop: 2 },
  waktu: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.grey, marginTop: 4 },
  refund: { fontSize: FontSize.xs, fontFamily: Font.semibold, color: t.pastel.mint.teks, marginTop: 4 },
  kanan: { alignItems: 'flex-end', gap: 6 },
  harga: { fontSize: FontSize.md, fontFamily: Font.bold, color: t.colors.textPrimary },
})
