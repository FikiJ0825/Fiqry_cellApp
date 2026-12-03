import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import Avatar from '../../../components/ui/Avatar'
import { FontSize, Radius, Font } from '../../../constants/theme'
import { formatNomorWaDisplay } from '../../../lib/auth-utils'
import { formatRupiah } from '../../../lib/format'
import { supabase } from '../../../lib/supabase'
import { formatWaktu } from '../../../lib/transaksi'
import { Theme, useStyles, useTheme } from '../../../lib/theme'
import { useJarakBawah } from '../../../lib/useJarakBawah'

interface AgenDetail {
  id: string
  nama: string | null
  nomor_wa: string | null
  saldo: number
  saldo_bonus_pending: number | null
  tier: string | null
  aktif: boolean | null
  dibuat_pada: string | null
  kode_referral: string | null
  foto_url: string | null
}

export default function AgenDetailScreen() {
  const styles = useStyles(buatStyles)
  const jarakBawah = useJarakBawah(40)
  const { colors } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [agen, setAgen] = useState<AgenDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const [jumlah, setJumlah] = useState('')
  const [catatan, setCatatan] = useState('')

  const muat = useCallback(async () => {
    setErrorMessage('')
    const { data, error } = await supabase
      .from('profiles')
      .select('id, nama, nomor_wa, saldo, saldo_bonus_pending, tier, aktif, dibuat_pada, kode_referral, foto_url')
      .eq('id', id)
      .single()

    if (error) setErrorMessage(`Gagal memuat agen: ${error.message}`)
    else setAgen({ ...data, saldo: Number(data.saldo ?? 0) } as AgenDetail)
    setLoading(false)
  }, [id])

  useFocusEffect(
    useCallback(() => {
      muat()
    }, [muat]),
  )

  const ubahSaldo = async (arah: 1 | -1) => {
    const nominal = Number(jumlah.replace(/\D/g, ''))
    if (!nominal) {
      Alert.alert('Jumlah belum diisi', 'Isi nominal dalam rupiah, tanpa titik.')
      return
    }

    const aksi = arah === 1 ? 'Tambah' : 'Kurangi'
    Alert.alert(`${aksi} saldo`, `${aksi} ${formatRupiah(nominal)} untuk ${agen?.nama ?? 'agen ini'}?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: aksi,
        onPress: async () => {
          setBusy(true)
          const { error } = await supabase.rpc('tambah_saldo_admin', {
            p_agen_id: id,
            p_jumlah: nominal * arah,
            p_catatan: catatan,
          })
          setBusy(false)

          if (error) {
            Alert.alert('Gagal', error.message)
            return
          }
          setJumlah('')
          setCatatan('')
          await muat()
          Alert.alert('Berhasil', 'Saldo agen diperbarui')
        },
      },
    ])
  }

  const ubahProfil = async (perubahan: { aktif?: boolean; tier?: 'biasa' | 'master' }) => {
    setBusy(true)
    // Tier lewat RPC: Master manual juga mendapat masa tenggang 2 bulan (tidak langsung turun malam itu)
    const { error } = perubahan.tier
      ? await supabase.rpc('ubah_tier_admin', { p_agen: id, p_tier: perubahan.tier })
      : await supabase.from('profiles').update(perubahan).eq('id', id)
    setBusy(false)

    if (error) {
      Alert.alert('Gagal', error.message)
      return
    }
    await muat()
  }

  const gantiTier = (tierBaru: 'biasa' | 'master') => {
    if (agen?.tier === tierBaru) return
    Alert.alert('Ubah tier', `Ubah tier ${agen?.nama ?? 'agen'} menjadi ${tierBaru === 'master' ? 'Agen Master' : 'Agen Reguler'}?`, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Ubah', onPress: () => ubahProfil({ tier: tierBaru }) },
    ])
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    )
  }

  if (!agen) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{errorMessage || 'Agen tidak ditemukan'}</Text>
      </View>
    )
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: agen.nama ?? 'Detail Agen' }} />
      <ScrollView style={styles.container} contentContainerStyle={[styles.content, { paddingBottom: jarakBawah }]} keyboardShouldPersistTaps="handled">
        <View style={styles.avatarWrap}>
          <Avatar nama={agen.nama} fotoUrl={agen.foto_url} ukuran={88} timbul />
        </View>

        <View style={styles.card}>
          <Text style={styles.saldoLabel}>Saldo</Text>
          <Text style={styles.saldoValue}>{formatRupiah(agen.saldo)}</Text>
          <Baris label="Nomor WA" nilai={agen.nomor_wa ? formatNomorWaDisplay(agen.nomor_wa) : '-'} />
          <Baris label="Kode referral" nilai={agen.kode_referral ?? '-'} />
          <Baris label="Bonus menunggu klaim" nilai={formatRupiah(Number(agen.saldo_bonus_pending ?? 0))} />
          <Baris label="Bergabung" nilai={formatWaktu(agen.dibuat_pada) || '-'} />
        </View>

        <Text style={styles.sectionTitle}>Tambah / Kurangi Saldo</Text>
        <View style={styles.card}>
          <TextInput
            style={styles.input}
            value={jumlah}
            onChangeText={(v) => setJumlah(v.replace(/\D/g, ''))}
            placeholder="Nominal (Rp)"
            placeholderTextColor={colors.grey}
            keyboardType="number-pad"
            editable={!busy}
          />
          <TextInput
            style={styles.input}
            value={catatan}
            onChangeText={setCatatan}
            placeholder="Catatan (mis. top-up transfer BCA)"
            placeholderTextColor={colors.grey}
            editable={!busy}
          />
          <View style={styles.btnRow}>
            <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={() => ubahSaldo(1)} disabled={busy}>
              <Text style={styles.btnPrimaryText}>Tambah</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.btnOutline]} onPress={() => ubahSaldo(-1)} disabled={busy}>
              <Text style={styles.btnOutlineText}>Kurangi</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Pengaturan Akun</Text>
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Akun aktif</Text>
            <Switch
              value={agen.aktif !== false}
              onValueChange={(v) => ubahProfil({ aktif: v })}
              disabled={busy}
              trackColor={{ false: colors.border, true: colors.primaryLight }}
              thumbColor={agen.aktif !== false ? colors.primary : colors.grey}
            />
          </View>
          <Text style={styles.fieldLabel}>Tier</Text>
          <View style={styles.btnRow}>
            {(['biasa', 'master'] as const).map((t) => {
              const dipilih = (agen.tier === 'master' ? 'master' : 'biasa') === t
              return (
                <TouchableOpacity
                  key={t}
                  style={[styles.btn, dipilih ? styles.btnPrimary : styles.btnOutline]}
                  onPress={() => gantiTier(t)}
                  disabled={busy}
                >
                  <Text style={dipilih ? styles.btnPrimaryText : styles.btnOutlineText}>
                    {t === 'master' ? 'Agen Master' : 'Agen Reguler'}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

function Baris({ label, nilai }: { label: string; nilai: string }) {
  const styles = useStyles(buatStyles)
  return (
    <View style={styles.baris}>
      <Text style={styles.barisLabel}>{label}</Text>
      <Text style={styles.barisNilai}>{nilai}</Text>
    </View>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: t.colors.surface },
  content: { padding: 16, paddingBottom: 40 },
  avatarWrap: { alignItems: 'center', marginBottom: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.surface },
  errorText: { fontFamily: Font.regular, color: t.colors.error, fontSize: FontSize.sm, textAlign: 'center' },
  card: {
    backgroundColor: t.colors.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: 16,
    marginBottom: 16,
  },
  saldoLabel: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
  saldoValue: { fontSize: FontSize.xxl, fontFamily: Font.bold, color: t.colors.accent, marginBottom: 8 },
  baris: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  barisLabel: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
  barisNilai: { fontSize: FontSize.sm, color: t.colors.textPrimary, fontFamily: Font.semibold },
  sectionTitle: { fontSize: FontSize.md, fontFamily: Font.bold, color: t.colors.textPrimary, marginBottom: 8 },
  input: { fontFamily: Font.regular,
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: FontSize.md,
    color: t.colors.textPrimary,
    marginBottom: 10,
  },
  btnRow: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, borderRadius: Radius.md, paddingVertical: 12, alignItems: 'center', borderWidth: 1 },
  btnPrimary: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  btnPrimaryText: { color: t.colors.textWhite, fontFamily: Font.bold, fontSize: FontSize.md },
  btnOutline: { backgroundColor: t.colors.background, borderColor: t.colors.primary },
  btnOutlineText: { color: t.colors.accent, fontFamily: Font.bold, fontSize: FontSize.md },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  switchLabel: { fontFamily: Font.regular, fontSize: FontSize.md, color: t.colors.textPrimary },
  fieldLabel: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary, marginBottom: 6 },
})
