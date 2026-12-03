import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Chip from '../../components/ui/Chip'
import Input from '../../components/ui/Input'
import Loading from '../../components/ui/Loading'
import QrisSheet, { PesananQris } from '../../components/ui/QrisSheet'
import Screen from '../../components/ui/Screen'
import { QRIS_PAYLOAD_STATIS } from '../../constants/config'
import { Font, FontSize, Radius, Spacing } from '../../constants/theme'
import { formatRupiah } from '../../lib/format'
import { ambilProfilSaya, ProfilSaya } from '../../lib/profil'
import { supabase } from '../../lib/supabase'
import { Theme, useStyles, useTheme } from '../../lib/theme'
import { bukaTopupWa, TOPUP_MAKSIMAL, TOPUP_MINIMAL, TOPUP_PILIHAN } from '../../lib/topup'
import { formatWaktu } from '../../lib/transaksi'
import { useJarakBawah } from '../../lib/useJarakBawah'

interface TopupQrisRow {
  id: string
  jumlah: number
  total_bayar: number
  kode_unik: number
  status: 'menunggu_pembayaran' | 'berhasil' | 'gagal'
  kedaluwarsa_at: string | null
  dibuat_pada: string
}

/** Top up saldo lewat QRIS statis bernominal unik (migrasi 012). Dikonfirmasi otomatis oleh
 * terima-notifikasi-bayar (notifikasi DANA Bisnis) atau manual oleh admin. */
export default function TopupScreen() {
  const styles = useStyles(buatStyles)
  const jarakBawah = useJarakBawah(Spacing.xxl)
  const { pastel } = useTheme()
  const router = useRouter()
  const [profil, setProfil] = useState<ProfilSaya | null>(null)
  const [riwayat, setRiwayat] = useState<TopupQrisRow[]>([])
  const [loading, setLoading] = useState(true)
  const [nominal, setNominal] = useState('')
  const [membuat, setMembuat] = useState(false)
  const [pesanError, setPesanError] = useState('')
  const [pesanan, setPesanan] = useState<PesananQris | null>(null)
  const [kodeUnikAktif, setKodeUnikAktif] = useState(0)

  const jumlah = Number(nominal.replace(/\D/g, '')) || 0
  const jumlahValid = jumlah >= TOPUP_MINIMAL && jumlah <= TOPUP_MAKSIMAL

  const muat = useCallback(async () => {
    try {
      const [profilSaya, hasil] = await Promise.all([
        ambilProfilSaya(),
        supabase
          .from('topup_qris')
          .select('id, jumlah, total_bayar, kode_unik, status, kedaluwarsa_at, dibuat_pada')
          .order('dibuat_pada', { ascending: false })
          .limit(5),
      ])
      setProfil(profilSaya)
      if (!hasil.error) {
        setRiwayat(
          ((hasil.data ?? []) as TopupQrisRow[]).map((r) => ({
            ...r,
            jumlah: Number(r.jumlah),
            total_bayar: Number(r.total_bayar),
          })),
        )
      }
    } catch {
      // saldo/riwayat gagal dimuat: layar tetap bisa dipakai
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    muat()
  }, [muat])

  const buatQris = async () => {
    setPesanError('')
    setMembuat(true)
    const { data, error } = await supabase.rpc('buat_topup_qris', { p_jumlah: jumlah })
    setMembuat(false)

    if (error || !data) {
      setPesanError(error?.message ?? 'Gagal membuat top up QRIS')
      return
    }

    const d = data as { id: string; jumlah: number; kode_unik: number; total_bayar: number; kedaluwarsa_at: string }
    setKodeUnikAktif(d.kode_unik)
    setPesanan({
      jenis: 'topup',
      transaksiId: d.id,
      namaProduk: 'Top up saldo',
      harga: Number(d.jumlah),
      kodeUnik: d.kode_unik,
      totalBayar: Number(d.total_bayar),
      kedaluwarsaAt: d.kedaluwarsa_at,
    })
    setNominal('')
  }

  const tutupSheet = () => {
    setPesanan(null)
    muat()
  }

  const labelStatus = (r: TopupQrisRow): { teks: string; warna: 'mint' | 'rose' | 'butter' } => {
    if (r.status === 'berhasil') return { teks: 'Berhasil', warna: 'mint' }
    if (r.status === 'gagal') return { teks: 'Gagal / batal', warna: 'rose' }
    return { teks: 'Menunggu bayar', warna: 'butter' }
  }

  if (loading) return <Loading />

  return (
    <Screen>
      <ScrollView style={styles.flex} contentContainerStyle={[styles.content, { paddingBottom: jarakBawah }]} keyboardShouldPersistTaps="handled">
        <Card style={styles.saldoKartu}>
          <Text style={styles.label}>Saldo Anda</Text>
          <Text style={styles.saldo}>{formatRupiah(profil?.saldo ?? 0)}</Text>
        </Card>

        {QRIS_PAYLOAD_STATIS ? (
          <Card style={styles.formKartu}>
            <Text style={styles.judul}>Top up lewat QRIS</Text>
            <Text style={styles.petunjuk}>
              Pilih nominal, lalu bayar persis sesuai total yang tampil (termasuk kode unik). Saldo bertambah
              otomatis setelah pembayaran diterima. Minimal{' '}
              {formatRupiah(TOPUP_MINIMAL)}.
            </Text>

            <View style={styles.pilihan}>
              {TOPUP_PILIHAN.map((p) => (
                <Chip
                  key={p}
                  label={formatRupiah(p)}
                  selected={jumlah === p}
                  onPress={() => {
                    setNominal(String(p))
                    setPesanError('')
                  }}
                />
              ))}
            </View>

            <Input
              label="Nominal lain"
              ikon="cash-outline"
              value={nominal ? jumlah.toLocaleString('id-ID') : ''}
              onChangeText={(v) => {
                setNominal(v.replace(/\D/g, '').slice(0, 8))
                setPesanError('')
              }}
              placeholder="Contoh: 75.000"
              keyboardType="number-pad"
              editable={!membuat}
              error={nominal && !jumlahValid ? `Nominal ${formatRupiah(TOPUP_MINIMAL)} - ${formatRupiah(TOPUP_MAKSIMAL)}` : undefined}
            />

            {pesanError ? <Text style={styles.error}>{pesanError}</Text> : null}

            <Button
              label="Bayar dengan QRIS"
              icon="qr-code-outline"
              onPress={buatQris}
              disabled={!jumlahValid}
              loading={membuat}
              style={styles.tombolPenuh}
            />
          </Card>
        ) : null}

        <Pressable
          style={styles.manual}
          onPress={() => bukaTopupWa(profil?.nama ?? null, profil?.nomor_wa ?? null)}
          accessibilityRole="button"
        >
          <Ionicons name="logo-whatsapp" size={18} color={pastel.rose.fg} />
          <Text style={styles.manualTeks}>Atau top up langsung lewat WhatsApp Admin</Text>
        </Pressable>

        <Text style={styles.bagian}>Top up terakhir</Text>
        {riwayat.length === 0 ? (
          <Text style={styles.kosong}>Belum ada top up lewat QRIS.</Text>
        ) : (
          riwayat.map((r) => {
            const status = labelStatus(r)
            return (
              <Card key={r.id} style={styles.baris}>
                <View style={styles.barisKiri}>
                  <Text style={styles.barisJumlah}>{formatRupiah(r.jumlah)}</Text>
                  <Text style={styles.barisWaktu}>{formatWaktu(r.dibuat_pada)}</Text>
                </View>
                <View style={[styles.pill, { backgroundColor: pastel[status.warna].bg }]}>
                  <Text style={[styles.pillTeks, { color: pastel[status.warna].teks }]}>{status.teks}</Text>
                </View>
              </Card>
            )
          })
        )}
      </ScrollView>

      <QrisSheet
        pesanan={pesanan}
        onTutup={tutupSheet}
        onLihatRiwayat={() => {
          tutupSheet()
          router.back()
        }}
        onChatAdmin={
          pesanan
            ? () =>
                bukaTopupWa(profil?.nama ?? null, profil?.nomor_wa ?? null, {
                  jumlah: pesanan.harga,
                  totalBayar: pesanan.totalBayar,
                  kodeUnik: kodeUnikAktif || pesanan.kodeUnik,
                })
            : undefined
        }
      />
    </Screen>
  )
}

const buatStyles = (t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    content: { padding: Spacing.xl, gap: Spacing.lg, paddingBottom: Spacing.xxl },
    saldoKartu: { gap: 2 },
    label: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
    saldo: { fontFamily: Font.bold, fontSize: FontSize.xxl, color: t.colors.primaryDark },
    judul: { fontFamily: Font.bold, fontSize: FontSize.lg, color: t.colors.textPrimary },
    petunjuk: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary, lineHeight: 20 },
    formKartu: { gap: Spacing.md },
    pilihan: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
    error: { fontFamily: Font.semibold, fontSize: FontSize.sm, color: t.colors.error },
    tombolPenuh: { alignSelf: 'stretch' },
    manual: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm },
    manualTeks: { fontFamily: Font.semibold, fontSize: FontSize.sm, color: t.colors.primary },
    bagian: { fontFamily: Font.bold, fontSize: FontSize.md, color: t.colors.textPrimary, marginTop: Spacing.sm },
    kosong: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
    baris: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md },
    barisKiri: { flex: 1 },
    barisJumlah: { fontFamily: Font.bold, fontSize: FontSize.md, color: t.colors.textPrimary },
    barisWaktu: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.textSecondary, marginTop: 2 },
    pill: { borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 3 },
    pillTeks: { fontSize: FontSize.xs, fontFamily: Font.bold },
  })
