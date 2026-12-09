import { Ionicons } from '@expo/vector-icons'
import * as Clipboard from 'expo-clipboard'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Alert, bukaTautanLuar } from '../../../lib/dialog'
import GantiNomorCard from '../../../components/profil/GantiNomorCard'
import KartuBonus from '../../../components/profil/KartuBonus'
import KartuReferral, { ProgresMaster } from '../../../components/profil/KartuReferral'
import MenuList from '../../../components/profil/MenuList'
import PilihTema from '../../../components/profil/PilihTema'
import ProfilHeader from '../../../components/profil/ProfilHeader'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import EmptyState from '../../../components/ui/EmptyState'
import Input from '../../../components/ui/Input'
import Loading from '../../../components/ui/Loading'
import Screen from '../../../components/ui/Screen'
import { NOMOR_WA_ADMIN } from '../../../constants/config'
import { FontSize, Radius, Spacing, Font } from '../../../constants/theme'
import { formatNomorWaDisplay, mapSupabaseError } from '../../../lib/auth-utils'
import { formatRupiah } from '../../../lib/format'
import { supabase } from '../../../lib/supabase'
import { useFotoProfil } from '../../../lib/useFotoProfil'
import { Theme, useStyles, useTheme } from '../../../lib/theme'
import { useTour } from '../../../lib/tour/useTour'

type Profile = {
  nama: string | null
  nomor_wa: string | null
  saldo: number | null
  saldo_bonus_pending: number | null
  tier: string | null
  aktif: boolean | null
  dibuat_pada: string | null
  kode_referral: string | null
  foto_url: string | null
}

const BULAN_INDONESIA = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]


function formatTanggalIndonesia(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  return `${date.getDate()} ${BULAN_INDONESIA[date.getMonth()]} ${date.getFullYear()}`
}

export default function ProfilScreen() {
  const styles = useStyles(buatStyles)
  const { pastel } = useTheme()
  const router = useRouter()
  const { mintaMulai } = useTour()

  const [profile, setProfile] = useState<Profile | null>(null)
  const [loadingProfile, setLoadingProfile] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [editNama, setEditNama] = useState('')
  const [gantiNomor, setGantiNomor] = useState(false)
  const [progres, setProgres] = useState<ProgresMaster | null>(null)
  const [saving, setSaving] = useState(false)
  const [claimingBonus, setClaimingBonus] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const { memuat: memuatFoto, ubah: ubahFoto } = useFotoProfil(
    profile?.foto_url ?? null,
    useCallback((url: string | null) => setProfile((p) => (p ? { ...p, foto_url: url } : p)), []),
  )

  const showError = (message: string) => {
    setErrorMessage(message)
    Alert.alert('Gagal', message)
  }

  const fetchProfile = useCallback(async () => {
    setLoadingProfile(true)
    setErrorMessage('')

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError || !user) {
        showError('Sesi tidak valid, silakan masuk kembali')
        return
      }

      const { data, error } = await supabase
        .from('profiles')
        .select(
          'nama, nomor_wa, saldo, saldo_bonus_pending, tier, aktif, dibuat_pada, kode_referral, foto_url',
        )
        .eq('id', user.id)
        .single()

      if (error) {
        showError(mapSupabaseError(error.message))
        return
      }

      setProfile(data)

      // Progres menuju Master; gagal dimuat (mis. migrasi 018 belum jalan) cukup disembunyikan
      const { data: dataProgres, error: errProgres } = await supabase.rpc('progres_master_saya')
      setProgres(errProgres ? null : (dataProgres as ProgresMaster))
    } catch {
      showError('Terjadi kesalahan, silakan coba lagi')
    } finally {
      setLoadingProfile(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      fetchProfile()
    }, [fetchProfile]),
  )

  const startEditing = () => {
    if (!profile) return

    setEditNama(profile.nama ?? '')
    setErrorMessage('')
    setGantiNomor(false)
    setIsEditing(true)
  }

  const cancelEditing = () => {
    setIsEditing(false)
    setErrorMessage('')
  }

  // Nomor WA tidak bisa diubah di sini: harus lewat GantiNomorCard (OTP ke nomor baru).
  const performSave = async (trimmedNama: string) => {
    setSaving(true)
    setErrorMessage('')

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError || !user) {
        showError('Sesi tidak valid, silakan masuk kembali')
        return
      }

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ nama: trimmedNama })
        .eq('id', user.id)

      if (updateError) {
        showError(mapSupabaseError(updateError.message))
        return
      }

      await fetchProfile()
      setIsEditing(false)

      Alert.alert('Berhasil', 'Profil berhasil diperbarui')
    } catch {
      showError('Terjadi kesalahan, silakan coba lagi')
    } finally {
      setSaving(false)
    }
  }

  const handleSave = () => {
    if (!profile) return

    setErrorMessage('')

    const trimmedNama = editNama.trim()

    if (!trimmedNama) {
      showError('Nama lengkap wajib diisi')
      return
    }

    performSave(trimmedNama)
  }

  const performClaimBonus = async (jumlah: number) => {
    setClaimingBonus(true)
    setErrorMessage('')

    try {
      // Atomik di server: kunci baris, buat klaim, kosongkan bonus, kembalikan jumlah yang diklaim.
      // Jumlah dari server dipakai untuk pesan WA, bukan nilai lokal yang bisa sudah usang.
      const { data: jumlahDiklaim, error: rpcError } = await supabase.rpc('klaim_bonus_referral')

      if (rpcError) {
        showError(mapSupabaseError(rpcError.message))
        await fetchProfile()
        return
      }

      const nominal = Number(jumlahDiklaim ?? jumlah)
      const nama = profile?.nama ?? 'Pengguna'
      const pesan = `Halo Admin, saya ${nama} ingin klaim bonus referral sebesar Rp${nominal.toLocaleString('id-ID')}`
      const urlWa = `https://wa.me/${NOMOR_WA_ADMIN}?text=${encodeURIComponent(pesan)}`
      if (!bukaTautanLuar(urlWa)) await Linking.openURL(urlWa)

      await fetchProfile()
    } catch {
      showError('Terjadi kesalahan, silakan coba lagi')
    } finally {
      setClaimingBonus(false)
    }
  }

  const handleClaimBonus = () => {
    if (!profile) return

    const jumlah = profile.saldo_bonus_pending ?? 0
    if (jumlah <= 0) return

    Alert.alert(
      'Klaim Bonus',
      `Klaim bonus sebesar ${formatRupiah(jumlah)}? Kamu akan diarahkan ke WhatsApp Admin untuk proses lebih lanjut.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Ya, Klaim',
          onPress: () => performClaimBonus(jumlah),
        },
      ],
    )
  }

  const handleCopyReferral = async () => {
    if (!profile?.kode_referral) return

    await Clipboard.setStringAsync(profile.kode_referral)
  }

  const handleLogout = () => {
    Alert.alert('Keluar', 'Apakah Anda yakin ingin keluar dari akun?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Ya, Keluar',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true)
          try {
            await supabase.auth.signOut()
            router.replace('/(auth)/login')
          } catch {
            showError('Gagal keluar, silakan coba lagi')
          } finally {
            setLoggingOut(false)
          }
        },
      },
    ])
  }

  if (loadingProfile) return <Loading />

  if (!profile) {
    return (
      <View style={styles.pusat}>
        <EmptyState
          ikon="person-circle-outline"
          judul="Profil tidak ditemukan"
          keterangan={errorMessage || undefined}
          aksiLabel="Coba Lagi"
          onAksi={fetchProfile}
        />
      </View>
    )
  }

  const isMaster = profile.tier?.toLowerCase() === 'master'
  const isInactive = profile.aktif === false
  const bonusPending = profile.saldo_bonus_pending ?? 0
  const hasBonusPending = bonusPending > 0

  return (
    <Screen>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <ProfilHeader
          nama={profile.nama}
          nomorWa={profile.nomor_wa ? formatNomorWaDisplay(profile.nomor_wa) : null}
          isMaster={isMaster}
          fotoUrl={profile.foto_url}
          onUbahFoto={ubahFoto}
          memuatFoto={memuatFoto}
        />

        <View style={styles.saldoWrap}>
          <Card>
            <Text style={styles.saldoLabel}>Saldo</Text>
            <Text style={styles.saldoValue}>{formatRupiah(profile.saldo)}</Text>
            {profile.dibuat_pada ? (
              <Text style={styles.memberSince}>Member sejak {formatTanggalIndonesia(profile.dibuat_pada)}</Text>
            ) : null}
          </Card>
        </View>

        <View style={styles.body}>
          {isInactive ? (
            <View style={styles.nonaktif}>
              <Ionicons name="warning" size={18} color={pastel.butter.teks} />
              <Text style={styles.nonaktifTeks}>Akun nonaktif, hubungi admin</Text>
            </View>
          ) : null}

          {isEditing ? (
            <Card style={styles.form}>
              <Text style={styles.formJudul}>Edit Profil</Text>

              {errorMessage ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              ) : null}

              <Input
                label="Nama Lengkap"
                ikon="person-outline"
                value={editNama}
                onChangeText={setEditNama}
                placeholder="Masukkan nama lengkap"
                autoCapitalize="words"
                editable={!saving}
              />

              <View style={styles.formAksi}>
                <Button label="Batal" variant="outline" onPress={cancelEditing} disabled={saving} style={styles.formTombol} />
                <Button label="Simpan" onPress={handleSave} loading={saving} style={styles.formTombol} />
              </View>
            </Card>
          ) : gantiNomor ? (
            <GantiNomorCard
              nomorSekarang={profile.nomor_wa}
              onBatal={() => setGantiNomor(false)}
              onSelesai={() => {
                setGantiNomor(false)
                fetchProfile()
              }}
            />
          ) : (
            <>
              <Card style={styles.info}>
                <View style={styles.infoBaris}>
                  <Text style={styles.infoLabel}>Nama</Text>
                  <Text style={styles.infoNilai}>{profile.nama ?? '-'}</Text>
                </View>
                <View style={styles.garis} />
                <View style={styles.infoBaris}>
                  <Text style={styles.infoLabel}>Nomor WhatsApp</Text>
                  <Text style={styles.infoNilai}>
                    {profile.nomor_wa ? formatNomorWaDisplay(profile.nomor_wa) : '-'}
                  </Text>
                </View>
                <View style={styles.formAksi}>
                  <Button label="Edit Nama" icon="create-outline" variant="outline" size="sm" onPress={startEditing} style={styles.formTombol} />
                  <Button label="Ganti Nomor" icon="logo-whatsapp" variant="outline" size="sm" onPress={() => setGantiNomor(true)} style={styles.formTombol} />
                </View>
              </Card>

              {hasBonusPending ? (
                <KartuBonus
                  jumlah={bonusPending}
                  memproses={claimingBonus}
                  nonaktif={claimingBonus || saving || loggingOut}
                  onKlaim={handleClaimBonus}
                />
              ) : null}

              <KartuReferral kode={profile.kode_referral} onSalin={handleCopyReferral} progres={progres} isMaster={isMaster} />
            </>
          )}

          <MenuList
            item={[
              {
                kunci: 'topup',
                ikon: 'wallet-outline',
                warna: 'mint',
                judul: 'Top-up Saldo',
                keterangan: 'Otomatis lewat QRIS',
                onPress: () => router.push('/(app)/topup'),
              },
              {
                kunci: 'pin',
                ikon: 'lock-closed-outline',
                warna: 'sky',
                judul: 'PIN Transaksi',
                keterangan: 'Buat atau ubah PIN 6 digit',
                onPress: () => router.push('/(app)/pin'),
              },
              {
                kunci: 'panduan',
                ikon: 'book-outline',
                warna: 'lilac',
                judul: 'Panduan',
                keterangan: 'Cara memakai AdePulsa',
                onPress: () => router.push('/(app)/panduan'),
              },
              {
                kunci: 'tur',
                ikon: 'compass-outline',
                warna: 'rose',
                judul: 'Tur Aplikasi',
                keterangan: 'Ulangi petunjuk fitur di Beranda',
                onPress: () => {
                  mintaMulai()
                  router.navigate('/(app)/(tabs)')
                },
              },
            ]}
          />

          <PilihTema />

          <MenuList
            item={[
              {
                kunci: 'privasi',
                ikon: 'shield-checkmark-outline',
                warna: 'butter',
                judul: 'Kebijakan Privasi',
                keterangan: 'Data apa yang kami simpan',
                onPress: () => router.push('/(app)/kebijakan-privasi'),
              },
              {
                kunci: 'syarat',
                ikon: 'document-text-outline',
                warna: 'sky',
                judul: 'Syarat Layanan',
                keterangan: 'Aturan memakai AdePulsa',
                onPress: () => router.push('/(app)/syarat-layanan'),
              },
              {
                kunci: 'hapus',
                ikon: 'trash-outline',
                warna: 'rose',
                judul: 'Hapus Akun',
                keterangan: 'Hapus akun dan data pribadimu',
                onPress: () => router.push('/(app)/hapus-akun'),
              },
            ]}
          />

          <Button
            label="Keluar"
            icon="log-out-outline"
            variant="danger"
            onPress={handleLogout}
            loading={loggingOut}
            disabled={saving || claimingBonus}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
    </Screen>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },
  scrollContent: { paddingBottom: 40 },
  pusat: { flex: 1, justifyContent: 'center', backgroundColor: t.colors.background },
  saldoWrap: { marginTop: Spacing.sm, marginHorizontal: Spacing.xl },
  saldoLabel: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
  saldoValue: { fontSize: FontSize.xxl + 4, fontFamily: Font.bold, color: t.colors.textPrimary, marginTop: 2 },
  memberSince: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.grey, marginTop: Spacing.sm },
  body: { padding: Spacing.xl, gap: Spacing.lg },
  nonaktif: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: t.pastel.butter.bg,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  nonaktifTeks: { flex: 1, fontSize: FontSize.sm, fontFamily: Font.semibold, color: t.pastel.butter.teks },
  info: { gap: Spacing.md },
  infoBaris: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.md },
  infoLabel: { fontFamily: Font.regular, flex: 1, fontSize: FontSize.sm, color: t.colors.textSecondary },
  infoNilai: { flex: 1, fontSize: FontSize.md, fontFamily: Font.semibold, color: t.colors.textPrimary, textAlign: 'right' },
  garis: { height: StyleSheet.hairlineWidth, backgroundColor: t.colors.border },
  form: { gap: Spacing.lg },
  formJudul: { fontSize: FontSize.lg, fontFamily: Font.bold, color: t.colors.textPrimary },
  formAksi: { flexDirection: 'row', gap: Spacing.md },
  formTombol: { flex: 1 },
  errorBox: { backgroundColor: t.pastel.rose.bg, borderRadius: Radius.md, padding: Spacing.md },
  errorText: { color: t.pastel.rose.teks, fontSize: FontSize.sm, fontFamily: Font.semibold, textAlign: 'center' },
})
