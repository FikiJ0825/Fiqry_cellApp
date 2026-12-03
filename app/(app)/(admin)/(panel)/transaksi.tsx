import { useFocusEffect } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { FontSize, Radius, Font } from '../../../../constants/theme'
import { formatRupiah } from '../../../../lib/format'
import { panggilFungsi } from '../../../../lib/functions'
import { supabase } from '../../../../lib/supabase'
import { formatWaktu, getStatusColor, getStatusLabel, STATUS_TRANSAKSI } from '../../../../lib/transaksi'
import Screen from '../../../../components/ui/Screen'
import { Theme, useStyles, useTheme } from '../../../../lib/theme'

interface TransaksiRow {
  id: string
  agen_id: string
  kode_produk: string
  nomor_tujuan: string
  status: string
  saldo_sebelum: number
  saldo_sesudah: number
  dibuat_pada: string
  metode_bayar: string | null
  total_bayar: number | null
  /** 'topup' = baris dari tabel topup_qris (kode_produk 'TOPUP', jumlah = nominal saldo masuk) */
  jenis?: 'transaksi' | 'topup'
  jumlah?: number
}

const BATAS = 200

export default function AdminTransaksiScreen() {
  const styles = useStyles(buatStyles)
  const { colors } = useTheme()
  const [data, setData] = useState<TransaksiRow[]>([])
  const [namaAgen, setNamaAgen] = useState<Record<string, string>>({})
  const [statusFilter, setStatusFilter] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const muat = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    setErrorMessage('')

    const [topupRes, trx, profil] = await Promise.all([
      supabase
        .from('topup_qris')
        .select('id, agen_id, jumlah, total_bayar, status, dibuat_pada')
        .order('dibuat_pada', { ascending: false })
        .limit(BATAS),
      supabase
        .from('transaksi')
        .select(
          'id, agen_id, kode_produk, nomor_tujuan, status, saldo_sebelum, saldo_sesudah, dibuat_pada, metode_bayar, total_bayar',
        )
        .order('dibuat_pada', { ascending: false })
        .limit(BATAS),
      supabase.from('profiles').select('id, nama'),
    ])

    if (trx.error) {
      setErrorMessage(`Gagal memuat transaksi: ${trx.error.message}`)
    } else {
      const topup: TransaksiRow[] = (topupRes.data ?? []).map((t) => ({
        id: t.id as string,
        agen_id: t.agen_id as string,
        kode_produk: 'TOPUP',
        nomor_tujuan: 'Top up saldo',
        status: t.status as string,
        saldo_sebelum: 0,
        saldo_sesudah: 0,
        dibuat_pada: t.dibuat_pada as string,
        metode_bayar: 'qris',
        total_bayar: Number(t.total_bayar),
        jenis: 'topup',
        jumlah: Number(t.jumlah),
      }))
      const gabungan = [...((trx.data ?? []) as TransaksiRow[]), ...topup].sort(
        (a, b) => new Date(b.dibuat_pada).getTime() - new Date(a.dibuat_pada).getTime(),
      )
      setData(gabungan)
      setNamaAgen(Object.fromEntries((profil.data ?? []).map((p) => [p.id, (p.nama as string | null) ?? ''])))
    }

    setLoading(false)
    setRefreshing(false)
  }, [])

  useFocusEffect(
    useCallback(() => {
      muat()
    }, [muat]),
  )

  const tampil = useMemo(() => {
    const q = search.trim().toLowerCase()
    return data.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false
      if (!q) return true
      return (
        t.nomor_tujuan.toLowerCase().includes(q) ||
        t.kode_produk.toLowerCase().includes(q) ||
        (namaAgen[t.agen_id] ?? '').toLowerCase().includes(q)
      )
    })
  }, [data, statusFilter, search, namaAgen])

  const selesaikan = (item: TransaksiRow, status: 'berhasil' | 'gagal') => {
    const pesan =
      status === 'gagal'
        ? `Tandai GAGAL dan kembalikan ${formatRupiah(item.saldo_sebelum - item.saldo_sesudah)} ke saldo agen?`
        : 'Tandai BERHASIL? Pastikan pulsa/produk sudah benar-benar masuk.'

    Alert.alert('Selesaikan transaksi', pesan, [
      { text: 'Batal', style: 'cancel' },
      {
        text: status === 'gagal' ? 'Gagal + Refund' : 'Berhasil',
        style: status === 'gagal' ? 'destructive' : 'default',
        onPress: async () => {
          const { error } = await supabase.rpc('selesaikan_transaksi_admin', {
            p_transaksi_id: item.id,
            p_status: status,
          })
          if (error) {
            Alert.alert('Gagal', error.message)
            return
          }
          await muat()
        },
      },
    ])
  }

  const konfirmasiBayar = (item: TransaksiRow) => {
    if (item.jenis === 'topup') {
      Alert.alert(
        'Konfirmasi top up QRIS',
        `Pastikan dana ${formatRupiah(item.total_bayar ?? 0)} sudah masuk. Saldo pengguna akan bertambah ${formatRupiah(item.jumlah ?? 0)}.`,
        [
          { text: 'Batal', style: 'cancel' },
          {
            text: 'Sudah Dibayar',
            onPress: async () => {
              const { error } = await supabase.rpc('konfirmasi_topup_qris', { p_id: item.id })
              if (error) Alert.alert('Gagal', error.message)
              await muat()
            },
          },
        ],
      )
      return
    }
    Alert.alert(
      'Konfirmasi pembayaran QRIS',
      `Pastikan dana ${formatRupiah(item.total_bayar ?? 0)} sudah masuk. Pesanan ${item.kode_produk} → ${item.nomor_tujuan} akan langsung dikirim.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Sudah Dibayar',
          onPress: async () => {
            const { error } = await panggilFungsi('konfirmasi-bayar-qris', { transaksi_id: item.id })
            if (error) Alert.alert('Gagal', error)
            await muat()
          },
        },
      ],
    )
  }

  const batalkanBayar = async (item: TransaksiRow) => {
    const { error } =
      item.jenis === 'topup'
        ? await supabase.rpc('batalkan_topup_qris', { p_id: item.id })
        : await supabase.rpc('batalkan_bayar_qris', { p_transaksi_id: item.id })
    if (error) Alert.alert('Gagal', error.message)
    await muat()
  }

  const bukaAksi = (item: TransaksiRow) => {
    if (item.status === 'menunggu_pembayaran') {
      const judulAksi = item.jenis === 'topup' ? 'Top up saldo' : `${item.kode_produk} → ${item.nomor_tujuan}`
      Alert.alert('Menunggu pembayaran QRIS', judulAksi, [
        { text: 'Konfirmasi Sudah Dibayar', onPress: () => konfirmasiBayar(item) },
        { text: 'Batalkan Pesanan', style: 'destructive', onPress: () => batalkanBayar(item) },
        { text: 'Tutup', style: 'cancel' },
      ])
      return
    }
    if (item.status !== 'pending' && item.status !== 'diproses') return
    Alert.alert('Transaksi belum selesai', `${item.kode_produk} → ${item.nomor_tujuan}`, [
      { text: 'Tandai Berhasil', onPress: () => selesaikan(item, 'berhasil') },
      { text: 'Tandai Gagal (refund)', style: 'destructive', onPress: () => selesaikan(item, 'gagal') },
      { text: 'Batal', style: 'cancel' },
    ])
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    )
  }

  return (
    <Screen>
    <View style={styles.container}>
      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder="Cari agen, kode produk, atau nomor tujuan"
        placeholderTextColor={colors.grey}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View>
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

      <FlatList
        keyboardShouldPersistTaps="handled"
        data={tampil}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => muat(true)} />}
        ListEmptyComponent={
          <Text style={errorMessage ? styles.errorText : styles.emptyText}>
            {errorMessage || 'Tidak ada transaksi.'}
          </Text>
        }
        renderItem={({ item }) => {
          const warna = getStatusColor(item.status, colors)
          const menungguBayar = item.status === 'menunggu_pembayaran'
          const belumSelesai = item.status === 'pending' || item.status === 'diproses' || menungguBayar
          return (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={belumSelesai ? 0.8 : 1}
              onPress={() => bukaAksi(item)}
            >
              <View style={styles.cardTop}>
                <Text style={styles.judul}>
                  {item.jenis === 'topup' ? 'Top Up Saldo' : `${item.kode_produk} → ${item.nomor_tujuan}`}
                </Text>
                <Text style={[styles.status, { color: warna, borderColor: warna }]}>{getStatusLabel(item.status)}</Text>
              </View>
              <Text style={styles.sub}>{namaAgen[item.agen_id] || 'Agen'}</Text>
              <View style={styles.cardBottom}>
                <Text style={styles.sub}>{formatWaktu(item.dibuat_pada)}</Text>
                <Text style={styles.harga}>
                  {menungguBayar
                    ? formatRupiah(item.total_bayar ?? 0)
                    : item.jenis === 'topup'
                      ? formatRupiah(item.jumlah ?? 0)
                      : formatRupiah(item.saldo_sebelum - item.saldo_sesudah)}
                </Text>
              </View>
              {belumSelesai ? (
                <Text style={styles.hint}>
                  {menungguBayar ? 'QRIS: ketuk untuk konfirmasi pembayaran' : 'Ketuk untuk menyelesaikan manual'}
                </Text>
              ) : null}
            </TouchableOpacity>
          )
        }}
      />
    </View>
    </Screen>
  )
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const styles = useStyles(buatStyles)
  return (
    <TouchableOpacity style={[styles.chip, selected && styles.chipSelected]} onPress={onPress} activeOpacity={0.75}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  search: { fontFamily: Font.regular,
    margin: 16,
    marginBottom: 0,
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: FontSize.md,
    backgroundColor: t.colors.background,
    color: t.colors.textPrimary,
  },
  chipRow: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  chip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.background,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipSelected: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  chipText: { fontSize: FontSize.sm, color: t.colors.textSecondary, fontFamily: Font.semibold },
  chipTextSelected: { color: t.colors.textWhite },
  list: { padding: 16, paddingTop: 4, gap: 10, paddingBottom: 32 },
  emptyText: { fontFamily: Font.regular, textAlign: 'center', color: t.colors.textSecondary, marginTop: 40 },
  errorText: { fontFamily: Font.regular, textAlign: 'center', color: t.colors.error, marginTop: 40 },
  card: {
    backgroundColor: t.colors.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: 14,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  judul: { flex: 1, fontSize: FontSize.md, fontFamily: Font.semibold, color: t.colors.textPrimary },
  status: {
    fontSize: FontSize.xs,
    fontFamily: Font.bold,
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  sub: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.textSecondary, marginTop: 4 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  harga: { fontSize: FontSize.md, fontFamily: Font.bold, color: t.colors.accent },
  hint: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.warning, marginTop: 6 },
})
